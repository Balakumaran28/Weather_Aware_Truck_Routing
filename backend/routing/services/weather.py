from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
import logging
from typing import Optional
import requests
from django.conf import settings
from django.core.cache import cache
from routing.services.risk_engine import cm_to_inches, mm_to_inches, mps_to_mph

logger = logging.getLogger(__name__)
USER_AGENT = "RouteGuard/1.0 (https://github.com/Balakumaran28/Weather_Aware_Truck_Routing)"
GRID_STEP = 0.2


@dataclass(frozen=True)
class HourlyWeatherPoint:
    time_iso: str
    wind_mph: Optional[float]
    rain_in_hr: Optional[float]
    snow_in_hr: Optional[float]
    temperature_f: Optional[float]
    condition: str


@dataclass(frozen=True)
class GridForecast:
    grid_key: str
    provider: str
    fetched_at_iso: str
    hourly: list[HourlyWeatherPoint]
    unavailable: bool = False


def snap_to_grid(lat: float, lon: float) -> tuple[float, float, str]:
    glat = round(round(lat / GRID_STEP) * GRID_STEP, 2)
    glon = round(round(lon / GRID_STEP) * GRID_STEP, 2)
    return glat, glon, f"{glat:.2f},{glon:.2f}"


def _parse_iso_utc(value: str) -> datetime:
    normalized = value.replace("Z", "+00:00")
    dt = datetime.fromisoformat(normalized)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _c_to_f(celsius: Optional[float]) -> Optional[float]:
    if celsius is None:
        return None
    return round((celsius * 9.0 / 5.0) + 32.0, 1)


def _fetch_open_meteo_batch(cells: list[tuple[float, float, str]]) -> dict[str, GridForecast]:
    results: dict[str, GridForecast] = {}
    if not cells:
        return results

    fetched_at = datetime.now(timezone.utc).isoformat()
    chunk_size = 40
    for i in range(0, len(cells), chunk_size):
        chunk = cells[i : i + chunk_size]
        lats = ",".join(f"{c[0]:.2f}" for c in chunk)
        lons = ",".join(f"{c[1]:.2f}" for c in chunk)
        resp = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": lats,
                "longitude": lons,
                "hourly": "wind_speed_10m,rain,snowfall,temperature_2m,weather_code",
                "wind_speed_unit": "mph",
                "precipitation_unit": "inch",
                "forecast_hours": 72,
                "timezone": "UTC",
            },
            timeout=settings.REQUEST_TIMEOUT_SECONDS,
        )
        resp.raise_for_status()
        payload = resp.json()
        items = payload if isinstance(payload, list) else [payload]

        for cell, item in zip(chunk, items):
            grid_key = cell[2]
            hourly_data = item.get("hourly", {})
            units = item.get("hourly_units", {})
            times = hourly_data.get("time", [])
            winds = hourly_data.get("wind_speed_10m", [])
            rains = hourly_data.get("rain", [])
            snows = hourly_data.get("snowfall", [])
            temps = hourly_data.get("temperature_2m", [])

            snow_unit = units.get("snowfall", "cm")
            rain_unit = units.get("rain", "inch")

            points: list[HourlyWeatherPoint] = []
            for idx, t in enumerate(times):
                w = float(winds[idx]) if idx < len(winds) and winds[idx] is not None else None
                r_raw = float(rains[idx]) if idx < len(rains) and rains[idx] is not None else None
                s_raw = float(snows[idx]) if idx < len(snows) and snows[idx] is not None else None
                temp_c = float(temps[idx]) if idx < len(temps) and temps[idx] is not None else None

                r_in = mm_to_inches(r_raw) if (r_raw is not None and rain_unit == "mm") else r_raw
                s_in = cm_to_inches(s_raw) if (s_raw is not None and snow_unit == "cm") else s_raw

                condition = "Clear"
                if s_in is not None and s_in >= 0.05:
                    condition = "Snow"
                elif r_in is not None and r_in >= 0.02:
                    condition = "Rain"
                elif w is not None and w >= 25.0:
                    condition = "Windy"

                points.append(
                    HourlyWeatherPoint(
                        time_iso=_parse_iso_utc(t).isoformat(),
                        wind_mph=round(w, 2) if w is not None else None,
                        rain_in_hr=round(r_in, 3) if r_in is not None else None,
                        snow_in_hr=round(s_in, 3) if s_in is not None else None,
                        temperature_f=_c_to_f(temp_c),
                        condition=condition,
                    )
                )

            results[grid_key] = GridForecast(
                grid_key=grid_key,
                provider="open-meteo",
                fetched_at_iso=fetched_at,
                hourly=points,
                unavailable=len(points) == 0,
            )
    return results


def _fetch_metno_single(glat: float, glon: float, grid_key: str) -> GridForecast:
    fetched_at = datetime.now(timezone.utc).isoformat()
    try:
        resp = requests.get(
            "https://api.met.no/weatherapi/locationforecast/2.0/compact",
            params={"lat": f"{glat:.2f}", "lon": f"{glon:.2f}"},
            headers={"User-Agent": USER_AGENT},
            timeout=settings.REQUEST_TIMEOUT_SECONDS,
        )
        resp.raise_for_status()
        payload = resp.json()
        timeseries = payload.get("properties", {}).get("timeseries", [])
        points: list[HourlyWeatherPoint] = []
        for entry in timeseries[:72]:
            time_iso = _parse_iso_utc(entry["time"]).isoformat()
            data = entry.get("data", {})
            instant = data.get("instant", {}).get("details", {})
            wind_mps = instant.get("wind_speed")
            temp_c = instant.get("air_temperature")

            next_1h = data.get("next_1_hours")
            next_6h = data.get("next_6_hours")
            precip_mm: Optional[float] = None
            symbol = ""

            if next_1h:
                precip_mm = next_1h.get("details", {}).get("precipitation_amount")
                symbol = next_1h.get("summary", {}).get("symbol_code", "")
            elif next_6h:
                raw_6h = next_6h.get("details", {}).get("precipitation_amount")
                precip_mm = (float(raw_6h) / 6.0) if raw_6h is not None else None
                symbol = next_6h.get("summary", {}).get("symbol_code", "")

            wind_mph = round(mps_to_mph(float(wind_mps)), 2) if wind_mps is not None else None
            rain_in: Optional[float] = None
            snow_in: Optional[float] = None

            if precip_mm is not None:
                precip_val = float(precip_mm)
                symbol_lower = symbol.lower()
                is_snow = "snow" in symbol_lower or ("sleet" in symbol_lower and (temp_c or 0.0) <= 1.0)
                if is_snow and precip_val > 0.0:
                    snow_in = round(mm_to_inches(precip_val) * 10.0, 3)
                    rain_in = 0.0
                else:
                    rain_in = round(mm_to_inches(precip_val), 3)
                    snow_in = 0.0

            condition = symbol.replace("_", " ").title() if symbol else "Forecast"
            points.append(
                HourlyWeatherPoint(
                    time_iso=time_iso,
                    wind_mph=wind_mph,
                    rain_in_hr=rain_in,
                    snow_in_hr=snow_in,
                    temperature_f=_c_to_f(float(temp_c)) if temp_c is not None else None,
                    condition=condition,
                )
            )

        return GridForecast(
            grid_key=grid_key,
            provider="met.no",
            fetched_at_iso=fetched_at,
            hourly=points,
            unavailable=len(points) == 0,
        )
    except requests.RequestException as exc:
        logger.warning("MET Norway fetch failed for %s: %s", grid_key, exc)
        return GridForecast(
            grid_key=grid_key,
            provider="unavailable",
            fetched_at_iso=fetched_at,
            hourly=[],
            unavailable=True,
        )


def fetch_forecasts_for_points(coords: list[tuple[float, float]]) -> dict[str, dict]:
    unique_cells: dict[str, tuple[float, float, str]] = {}
    for lat, lon in coords:
        glat, glon, gkey = snap_to_grid(lat, lon)
        if gkey not in unique_cells:
            unique_cells[gkey] = (glat, glon, gkey)

    forecasts: dict[str, dict] = {}
    missing_cells: list[tuple[float, float, str]] = []

    for gkey, cell in unique_cells.items():
        cached = cache.get(f"weather:{gkey}")
        if cached is not None:
            forecasts[gkey] = cached
        else:
            missing_cells.append(cell)

    if missing_cells:
        fetched: dict[str, GridForecast] = {}
        try:
            fetched = _fetch_open_meteo_batch(missing_cells)
        except requests.RequestException as exc:
            logger.warning("Open-Meteo batch failed, falling back to MET Norway: %s", exc)
            with ThreadPoolExecutor(max_workers=8) as pool:
                future_map = {
                    pool.submit(_fetch_metno_single, c[0], c[1], c[2]): c[2]
                    for c in missing_cells
                }
                for future in as_completed(future_map):
                    gkey = future_map[future]
                    fetched[gkey] = future.result()

        for gkey, gf in fetched.items():
            serialized = {
                "grid_key": gf.grid_key,
                "provider": gf.provider,
                "fetched_at_iso": gf.fetched_at_iso,
                "unavailable": gf.unavailable,
                "hourly": [asdict(pt) for pt in gf.hourly],
            }
            if not gf.unavailable:
                cache.set(f"weather:{gkey}", serialized, timeout=settings.WEATHER_CACHE_TTL_SECONDS)
            forecasts[gkey] = serialized

    return forecasts


def match_weather_for_eta(forecast: Optional[dict], eta_dt: datetime) -> Optional[dict]:
    if not forecast or forecast.get("unavailable") or not forecast.get("hourly"):
        return None

    target = eta_dt.astimezone(timezone.utc)
    best_point: Optional[dict] = None
    best_diff_seconds = float("inf")

    for point in forecast["hourly"]:
        pt_dt = _parse_iso_utc(point["time_iso"])
        diff = abs((pt_dt - target).total_seconds())
        if diff < best_diff_seconds:
            best_diff_seconds = diff
            best_point = point

    if best_point is None or best_diff_seconds > 3 * 3600:
        return None
    return best_point
