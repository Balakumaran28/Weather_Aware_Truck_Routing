from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import logging
from typing import Optional
from routing.models import RouteAnalysisRecord
from routing.services.checkpoints import generate_route_checkpoints
from routing.services.directions import fetch_route_alternatives
from routing.services.geocoding import GeocodedLocation, resolve_us_location
from routing.services.risk_engine import (
    RISK_HIGH,
    RISK_LOW,
    RISK_MODERATE,
    RISK_NO_TRAVEL,
    RISK_SEVERE,
    RISK_UNKNOWN,
    evaluate_checkpoint_risk,
    rank_routes,
)
from routing.services.weather import (
    fetch_forecasts_for_points,
    match_weather_for_eta,
    snap_to_grid,
)


def _parse_departure_utc(departure_date: str, departure_time: str) -> datetime:
    dt = datetime.fromisoformat(f"{departure_date}T{departure_time}")
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _build_corridor_timeline(
    forecasts: dict[str, dict],
    departure_dt: datetime,
) -> list[dict]:
    timeline_cells: list[dict] = []
    for gkey, forecast in forecasts.items():
        lat_str, lon_str = gkey.split(",")
        hours: list[dict] = []
        for offset in range(49):
            target_dt = departure_dt + timedelta(hours=offset)
            matched = match_weather_for_eta(forecast, target_dt)
            if matched:
                hours.append(
                    {
                        "offset_hour": offset,
                        "time_iso": target_dt.isoformat(),
                        "wind_mph": matched["wind_mph"],
                        "rain_in_hr": matched["rain_in_hr"],
                        "snow_in_hr": matched["snow_in_hr"],
                        "temperature_f": matched["temperature_f"],
                        "condition": matched["condition"],
                    }
                )
            else:
                hours.append(
                    {
                        "offset_hour": offset,
                        "time_iso": target_dt.isoformat(),
                        "wind_mph": None,
                        "rain_in_hr": None,
                        "snow_in_hr": None,
                        "temperature_f": None,
                        "condition": "Unavailable",
                    }
                )
        timeline_cells.append(
            {
                "grid_key": gkey,
                "lat": float(lat_str),
                "lon": float(lon_str),
                "provider": forecast.get("provider", "unavailable"),
                "hours": hours,
            }
        )
    return timeline_cells


def run_route_analysis(
    origin: str,
    destination: str,
    departure_date: str,
    departure_time: str,
    load_weight_lb: float,
    checkpoint_interval_miles: int,
    origin_coords: Optional[tuple[float, float]] = None,
    destination_coords: Optional[tuple[float, float]] = None,
) -> dict:
    departure_dt = _parse_departure_utc(departure_date, departure_time)

    if origin_coords is not None and destination_coords is not None:
        origin_loc = GeocodedLocation(
            label=origin,
            lat=origin_coords[0],
            lon=origin_coords[1],
            provider="selected",
        )
        dest_loc = GeocodedLocation(
            label=destination,
            lat=destination_coords[0],
            lon=destination_coords[1],
            provider="selected",
        )
    elif origin_coords is not None:
        origin_loc = GeocodedLocation(
            label=origin,
            lat=origin_coords[0],
            lon=origin_coords[1],
            provider="selected",
        )
        dest_loc = resolve_us_location(destination)
    elif destination_coords is not None:
        origin_loc = resolve_us_location(origin)
        dest_loc = GeocodedLocation(
            label=destination,
            lat=destination_coords[0],
            lon=destination_coords[1],
            provider="selected",
        )
    else:
        with ThreadPoolExecutor(max_workers=2) as pool:
            origin_future = pool.submit(resolve_us_location, origin)
            dest_future = pool.submit(resolve_us_location, destination)
            origin_loc = origin_future.result()
            dest_loc = dest_future.result()

    raw_routes = fetch_route_alternatives(
        origin_loc.lat,
        origin_loc.lon,
        dest_loc.lat,
        dest_loc.lon,
    )

    route_checkpoints_map: dict[str, list] = {}
    all_coords: list[tuple[float, float]] = []

    for route in raw_routes:
        coords = route["geometry"]["coordinates"]
        cps = generate_route_checkpoints(
            coords=coords,
            total_miles=route["distance_miles"],
            total_duration_seconds=route["duration_seconds"],
            departure_dt=departure_dt,
            interval_miles=checkpoint_interval_miles,
        )
        route_checkpoints_map[route["id"]] = cps
        for cp in cps:
            all_coords.append((cp.lat, cp.lon))

    forecasts = fetch_forecasts_for_points(all_coords)

    analyzed_routes: list[dict] = []
    alerts: list[dict] = []
    providers_used: set[str] = set()
    latest_fetch_iso: Optional[str] = None

    for route in raw_routes:
        cps = route_checkpoints_map[route["id"]]
        evaluated_checkpoints: list[dict] = []

        severe_miles = 0.0
        high_miles = 0.0
        moderate_miles = 0.0
        low_miles = 0.0
        no_travel_miles = 0.0
        unknown_miles = 0.0

        no_travel_count = 0
        unknown_count = 0
        weighted_risk_sum = 0.0
        known_miles_sum = 0.0

        for cp in cps:
            _, _, gkey = snap_to_grid(cp.lat, cp.lon)
            forecast = forecasts.get(gkey)
            if forecast:
                providers_used.add(forecast.get("provider", "unknown"))
                fetched_at = forecast.get("fetched_at_iso")
                if fetched_at and (latest_fetch_iso is None or fetched_at > latest_fetch_iso):
                    latest_fetch_iso = fetched_at

            matched = match_weather_for_eta(forecast, cp.eta_dt)
            wind_mph = matched["wind_mph"] if matched else None
            rain_in_hr = matched["rain_in_hr"] if matched else None
            snow_in_hr = matched["snow_in_hr"] if matched else None
            temperature_f = matched["temperature_f"] if matched else None
            condition = matched["condition"] if matched else "Unavailable"

            risk_eval = evaluate_checkpoint_risk(
                wind_mph=wind_mph,
                rain_in_hr=rain_in_hr,
                snow_in_hr=snow_in_hr,
                load_weight_lb=load_weight_lb,
            )

            combined = risk_eval.combined_risk
            if combined == RISK_NO_TRAVEL:
                no_travel_miles += cp.segment_miles
                no_travel_count += 1
            elif combined == RISK_SEVERE:
                severe_miles += cp.segment_miles
            elif combined == RISK_HIGH:
                high_miles += cp.segment_miles
            elif combined == RISK_MODERATE:
                moderate_miles += cp.segment_miles
            elif combined == RISK_LOW:
                low_miles += cp.segment_miles
            else:
                unknown_miles += cp.segment_miles
                unknown_count += 1

            if risk_eval.risk_score is not None:
                weighted_risk_sum += risk_eval.risk_score * cp.segment_miles
                known_miles_sum += cp.segment_miles

            if combined in (RISK_NO_TRAVEL, RISK_SEVERE, RISK_HIGH, RISK_UNKNOWN):
                alerts.append(
                    {
                        "route_id": route["id"],
                        "route_name": route["name"],
                        "checkpoint_index": cp.index,
                        "mile_marker": cp.mile_marker,
                        "eta_iso": cp.eta_iso,
                        "risk": combined,
                        "wind_mph": wind_mph,
                        "rain_in_hr": rain_in_hr,
                        "snow_in_hr": snow_in_hr,
                        "message": "; ".join(risk_eval.reasons)
                        if risk_eval.reasons
                        else f"{combined} condition detected at mile {cp.mile_marker:.1f}",
                    }
                )

            evaluated_checkpoints.append(
                {
                    "index": cp.index,
                    "lat": cp.lat,
                    "lon": cp.lon,
                    "grid_key": gkey,
                    "mile_marker": cp.mile_marker,
                    "segment_miles": cp.segment_miles,
                    "eta_iso": cp.eta_iso,
                    "hours_from_departure": cp.hours_from_departure,
                    "wind_mph": wind_mph,
                    "rain_in_hr": rain_in_hr,
                    "snow_in_hr": snow_in_hr,
                    "temperature_f": temperature_f,
                    "condition": condition,
                    "wind_risk": risk_eval.wind_risk,
                    "rain_risk": risk_eval.rain_risk,
                    "snow_risk": risk_eval.snow_risk,
                    "combined_risk": combined,
                    "risk_score": risk_eval.risk_score,
                    "load_escalated": risk_eval.load_escalated,
                    "has_missing_data": risk_eval.has_missing_data,
                    "reasons": risk_eval.reasons,
                }
            )

        avg_risk = (
            round(weighted_risk_sum / known_miles_sum, 3) if known_miles_sum > 0.0 else None
        )
        has_incomplete_weather = unknown_count > 0 or any(
            cp["has_missing_data"] for cp in evaluated_checkpoints
        )
        total_cps = len(evaluated_checkpoints)
        known_cps = total_cps - unknown_count
        completeness_pct = round((known_cps / total_cps) * 100.0, 1) if total_cps > 0 else 0.0

        analyzed_routes.append(
            {
                "id": route["id"],
                "name": route["name"],
                "provider": route["provider"],
                "distance_miles": route["distance_miles"],
                "duration_seconds": route["duration_seconds"],
                "duration_minutes": route["duration_minutes"],
                "geometry": route["geometry"],
                "checkpoint_count": total_cps,
                "severe_miles": round(severe_miles, 2),
                "high_miles": round(high_miles, 2),
                "moderate_miles": round(moderate_miles, 2),
                "low_miles": round(low_miles, 2),
                "no_travel_miles": round(no_travel_miles, 2),
                "unknown_miles": round(unknown_miles, 2),
                "no_travel_checkpoints": no_travel_count,
                "unknown_checkpoints": unknown_count,
                "average_risk_score": avg_risk,
                "has_incomplete_weather": has_incomplete_weather,
                "is_verified_safe": (not has_incomplete_weather) and (no_travel_count == 0),
                "weather_completeness_pct": completeness_pct,
                "checkpoints": evaluated_checkpoints,
            }
        )

    recommended_id, no_safe_route, ordered_ids, explanation = rank_routes(analyzed_routes)
    rank_lookup = {rid: idx + 1 for idx, rid in enumerate(ordered_ids)}

    for route in analyzed_routes:
        route["is_recommended"] = route["id"] == recommended_id
        route["safety_rank"] = rank_lookup.get(route["id"])

    try:
        RouteAnalysisRecord.objects.create(
            origin_query=origin_loc.label[:255],
            destination_query=dest_loc.label[:255],
            departure_datetime=departure_dt,
            load_weight_lb=load_weight_lb,
            checkpoint_interval_miles=checkpoint_interval_miles,
            recommended_route_id=recommended_id,
            no_safe_route=no_safe_route,
        )
    except Exception:
        logging.getLogger(__name__).warning("Skipping audit record persistence due to database error")

    corridor_grid = _build_corridor_timeline(forecasts, departure_dt)

    return {
        "origin": {
            "label": origin_loc.label,
            "lat": origin_loc.lat,
            "lon": origin_loc.lon,
        },
        "destination": {
            "label": dest_loc.label,
            "lat": dest_loc.lat,
            "lon": dest_loc.lon,
        },
        "departure_iso": departure_dt.isoformat(),
        "load_weight_lb": load_weight_lb,
        "checkpoint_interval_miles": checkpoint_interval_miles,
        "recommended_route_id": recommended_id,
        "no_safe_route": no_safe_route,
        "recommendation_explanation": explanation,
        "routes": analyzed_routes,
        "alerts": alerts,
        "corridor_forecast_grid": corridor_grid,
        "metadata": {
            "weather_providers": sorted(providers_used),
            "forecast_fetched_at_iso": latest_fetch_iso,
            "unique_grid_cells": len(forecasts),
            "route_count": len(analyzed_routes),
            "route_availability_note": (
                None
                if len(analyzed_routes) >= 3
                else f"Only {len(analyzed_routes)} genuinely distinct route alternative(s) were available from the routing provider for this corridor."
            ),
        },
    }
