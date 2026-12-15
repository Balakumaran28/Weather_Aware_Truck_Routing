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


def decode_polyline6(encoded: str) -> list[list[float]]:
    coordinates: list[list[float]] = []
    index = 0
    lat = 0
    lon = 0
    length = len(encoded)

    while index < length:
        shift = 0
        result = 0
        while True:
            byte = ord(encoded[index]) - 63
            index += 1
            result |= (byte & 0x1F) << shift
            shift += 5
            if byte < 0x20:
                break
        d_lat = ~(result >> 1) if (result & 1) else (result >> 1)
        lat += d_lat

        shift = 0
        result = 0
        while True:
            byte = ord(encoded[index]) - 63
            index += 1
            result |= (byte & 0x1F) << shift
            shift += 5
            if byte < 0x20:
                break
        d_lon = ~(result >> 1) if (result & 1) else (result >> 1)
        lon += d_lon

        coordinates.append([round(lon * 1e-6, 6), round(lat * 1e-6, 6)])

    return coordinates


def _route_fingerprint(route: RouteOption) -> tuple:
    coords = route.geometry.get("coordinates", [])
    if not coords:
        return (round(route.distance_miles, 1), round(route.duration_minutes, 1))
    n = len(coords)
    sample_indices = [0, n // 4, n // 2, (3 * n) // 4, n - 1]
    sampled = tuple(
        (round(coords[i][0], 2), round(coords[i][1], 2)) for i in sample_indices
    )
    return sampled


def deduplicate_routes(routes: list[RouteOption]) -> list[RouteOption]:
    unique: list[RouteOption] = []
    seen_fingerprints: set[tuple] = set()

    for route in routes:
        fp = _route_fingerprint(route)
        if fp in seen_fingerprints:
            continue
        seen_fingerprints.add(fp)
        idx = len(unique) + 1
        unique.append(
            RouteOption(
                id=f"route-{idx}",
                name=f"Route {idx}",
                distance_miles=route.distance_miles,
                duration_seconds=route.duration_seconds,
                duration_minutes=route.duration_minutes,
                geometry=route.geometry,
                provider=route.provider,
            )
        )
        if len(unique) == 3:
            break

    return unique


def _route_cache_key(origin_lat: float, origin_lon: float, dest_lat: float, dest_lon: float) -> str:
    raw = f"{origin_lat:.4f},{origin_lon:.4f}->{dest_lat:.4f},{dest_lon:.4f}"
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]
    return f"directions:v2:{digest}"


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
    return deduplicate_routes(routes)


def _fetch_valhalla_routes(
    origin_lat: float,
    origin_lon: float,
    dest_lat: float,
    dest_lon: float,
) -> list[RouteOption]:
    payload = {
        "locations": [
            {"lat": origin_lat, "lon": origin_lon},
            {"lat": dest_lat, "lon": dest_lon},
        ],
        "costing": "auto",
        "alternates": 2,
        "units": "miles",
    }
    resp = requests.post(
        "https://valhalla1.openstreetmap.de/route",
        json=payload,
        timeout=settings.REQUEST_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    data = resp.json()

    raw_trips: list[dict] = []
    if "trip" in data:
        raw_trips.append(data["trip"])
    for alt in data.get("alternates", []):
        if isinstance(alt, dict) and "trip" in alt:
            raw_trips.append(alt["trip"])

    routes: list[RouteOption] = []
    for idx, trip in enumerate(raw_trips[:3], start=1):
        summary = trip.get("summary", {})
        legs = trip.get("legs", [])
        coords: list[list[float]] = []
        for leg in legs:
            shape = leg.get("shape", "")
            if shape:
                decoded = decode_polyline6(shape)
                if coords and decoded:
                    coords.extend(decoded[1:])
                else:
                    coords.extend(decoded)

        if not coords:
            continue

        distance_miles = round(float(summary.get("length", 0.0)), 2)
        duration_sec = float(summary.get("time", 0.0))
        routes.append(
            RouteOption(
                id=f"route-{idx}",
                name=f"Route {idx}",
                distance_miles=distance_miles,
                duration_seconds=round(duration_sec, 1),
                duration_minutes=round(duration_sec / 60.0, 1),
                geometry={"type": "LineString", "coordinates": coords},
                provider="valhalla",
            )
        )
    return deduplicate_routes(routes)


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
    return deduplicate_routes(routes)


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

    candidates: list[list[RouteOption]] = []
    provider = settings.ROUTING_PROVIDER
    errors: list[str] = []

    if settings.MAPBOX_ACCESS_TOKEN and provider in ("auto", "mapbox"):
        try:
            mb_routes = _fetch_mapbox_routes(origin_lat, origin_lon, dest_lat, dest_lon)
            if mb_routes:
                candidates.append(mb_routes)
        except requests.RequestException as exc:
            logger.warning("Mapbox directions failed: %s", exc)
            errors.append(str(exc))

    best_so_far = max((len(c) for c in candidates), default=0)
    if best_so_far < 3 and provider in ("auto", "valhalla"):
        try:
            val_routes = _fetch_valhalla_routes(origin_lat, origin_lon, dest_lat, dest_lon)
            if val_routes:
                candidates.append(val_routes)
        except requests.RequestException as exc:
            logger.warning("Valhalla directions failed: %s", exc)
            errors.append(str(exc))

    best_so_far = max((len(c) for c in candidates), default=0)
    if best_so_far < 3 and provider in ("auto", "osrm"):
        try:
            osrm_routes = _fetch_osrm_routes(origin_lat, origin_lon, dest_lat, dest_lon)
            if osrm_routes:
                candidates.append(osrm_routes)
        except (requests.RequestException, DirectionsError) as exc:
            logger.warning("OSRM directions failed: %s", exc)
            errors.append(str(exc))

    if not candidates:
        if errors:
            raise DirectionsError("Unable to reach routing service for route alternatives.")
        raise DirectionsError("No drivable truck routes were found between the selected locations.")

    best_routes = max(candidates, key=len)
    if not best_routes:
        raise DirectionsError("No drivable truck routes were found between the selected locations.")

    serialized = [asdict(route) for route in best_routes[:3]]
    cache.set(key, serialized, timeout=1800)
    return serialized
