import hashlib
import logging
from dataclasses import asdict, dataclass
import requests
from django.conf import settings
from django.core.cache import cache
from routing.services.risk_engine import meters_to_miles

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class RouteOption:
    id: str
    name: str
    distance_miles: float
    duration_seconds: float
    duration_minutes: float
    geometry: dict
    provider: str


class DirectionsError(Exception):
    pass


def _route_cache_key(origin_lat: float, origin_lon: float, dest_lat: float, dest_lon: float) -> str:
    raw = f"{origin_lat:.4f},{origin_lon:.4f}->{dest_lat:.4f},{dest_lon:.4f}"
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]
    return f"directions:{digest}"


def _fetch_mapbox_routes(
    origin_lat: float,
    origin_lon: float,
    dest_lat: float,
    dest_lon: float,
) -> list[RouteOption]:
    token = settings.MAPBOX_ACCESS_TOKEN
    if not token:
        return []
    coords = f"{origin_lon},{origin_lat};{dest_lon},{dest_lat}"
    url = f"https://api.mapbox.com/directions/v5/mapbox/driving/{coords}"
    params = {
        "alternatives": "true",
        "geometries": "geojson",
        "overview": "full",
        "access_token": token,
    }
    resp = requests.get(url, params=params, timeout=settings.REQUEST_TIMEOUT_SECONDS)
    resp.raise_for_status()
    payload = resp.json()
    routes: list[RouteOption] = []
    for idx, route in enumerate(payload.get("routes", [])[:3], start=1):
        distance_miles = round(meters_to_miles(float(route["distance"])), 2)
        duration_sec = float(route["duration"])
        routes.append(
            RouteOption(
                id=f"route-{idx}",
                name=f"Route {idx}",
                distance_miles=distance_miles,
                duration_seconds=round(duration_sec, 1),
                duration_minutes=round(duration_sec / 60.0, 1),
                geometry=route["geometry"],
                provider="mapbox",
            )
        )
    return routes


def _fetch_osrm_routes(
    origin_lat: float,
    origin_lon: float,
    dest_lat: float,
    dest_lon: float,
) -> list[RouteOption]:
    coords = f"{origin_lon},{origin_lat};{dest_lon},{dest_lat}"
    url = f"https://router.project-osrm.org/route/v1/driving/{coords}"
    params = {
        "alternatives": 3,
        "overview": "full",
        "geometries": "geojson",
    }
    resp = requests.get(url, params=params, timeout=settings.REQUEST_TIMEOUT_SECONDS)
    resp.raise_for_status()
    payload = resp.json()
    if payload.get("code") != "Ok":
        raise DirectionsError(payload.get("message", "Routing engine returned an error."))

    routes: list[RouteOption] = []
    for idx, route in enumerate(payload.get("routes", [])[:3], start=1):
        distance_miles = round(meters_to_miles(float(route["distance"])), 2)
        duration_sec = float(route["duration"])
        routes.append(
            RouteOption(
                id=f"route-{idx}",
                name=f"Route {idx}",
                distance_miles=distance_miles,
                duration_seconds=round(duration_sec, 1),
                duration_minutes=round(duration_sec / 60.0, 1),
                geometry=route["geometry"],
                provider="osrm",
            )
        )
    return routes


def fetch_route_alternatives(
    origin_lat: float,
    origin_lon: float,
    dest_lat: float,
    dest_lon: float,
) -> list[dict]:
    key = _route_cache_key(origin_lat, origin_lon, dest_lat, dest_lon)
    cached = cache.get(key)
    if cached is not None:
        return cached

    routes: list[RouteOption] = []
    provider = settings.ROUTING_PROVIDER

    if settings.MAPBOX_ACCESS_TOKEN and provider != "osrm":
        try:
            routes = _fetch_mapbox_routes(origin_lat, origin_lon, dest_lat, dest_lon)
        except requests.RequestException as exc:
            logger.warning("Mapbox directions failed, falling back to OSRM: %s", exc)

    if not routes:
        try:
            routes = _fetch_osrm_routes(origin_lat, origin_lon, dest_lat, dest_lon)
        except requests.RequestException as exc:
            logger.error("OSRM directions failed: %s", exc)
            raise DirectionsError("Unable to reach routing service for route alternatives.") from exc

    if not routes:
        raise DirectionsError("No drivable truck routes were found between the selected locations.")

    serialized = [asdict(route) for route in routes]
    cache.set(key, serialized, timeout=1800)
    return serialized
