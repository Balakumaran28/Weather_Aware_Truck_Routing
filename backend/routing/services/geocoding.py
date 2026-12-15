import hashlib
import logging
from dataclasses import asdict, dataclass
from typing import Optional
import requests
from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)
USER_AGENT = "RouteGuard/1.0 (https://github.com/Balakumaran28/Weather_Aware_Truck_Routing)"


@dataclass(frozen=True)
class GeocodedLocation:
    label: str
    lat: float
    lon: float
    provider: str


class GeocodingError(Exception):
    pass


def _cache_key(prefix: str, query: str) -> str:
    digest = hashlib.sha256(query.strip().lower().encode("utf-8")).hexdigest()[:24]
    return f"geocoding:{prefix}:{digest}"


def _geocode_mapbox(query: str, limit: int) -> list[GeocodedLocation]:
    token = settings.MAPBOX_ACCESS_TOKEN
    if not token:
        return []
    url = f"https://api.mapbox.com/geocoding/v5/mapbox.places/{requests.utils.quote(query)}.json"
    params = {
        "country": "us",
        "types": "place,locality,postcode,address,region",
        "limit": limit,
        "access_token": token,
    }
    resp = requests.get(url, params=params, timeout=settings.REQUEST_TIMEOUT_SECONDS)
    resp.raise_for_status()
    payload = resp.json()
    results: list[GeocodedLocation] = []
    for feature in payload.get("features", []):
        center = feature.get("center", [])
        if len(center) == 2:
            results.append(
                GeocodedLocation(
                    label=feature.get("place_name", query),
                    lat=float(center[1]),
                    lon=float(center[0]),
                    provider="mapbox",
                )
            )
    return results


def _geocode_nominatim(query: str, limit: int) -> list[GeocodedLocation]:
    url = "https://nominatim.openstreetmap.org/search"
    params = {
        "q": query,
        "countrycodes": "us",
        "format": "json",
        "limit": limit,
        "addressdetails": 1,
    }
    headers = {"User-Agent": USER_AGENT}
    resp = requests.get(
        url,
        params=params,
        headers=headers,
        timeout=settings.REQUEST_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    payload = resp.json()
    results: list[GeocodedLocation] = []
    for item in payload:
        results.append(
            GeocodedLocation(
                label=item.get("display_name", query),
                lat=float(item["lat"]),
                lon=float(item["lon"]),
                provider="nominatim",
            )
        )
    return results


def search_us_locations(query: str, limit: int = 5) -> list[dict]:
    cleaned = query.strip()
    if len(cleaned) < 2:
        return []

    key = _cache_key(f"search:{limit}", cleaned)
    cached = cache.get(key)
    if cached is not None:
        return cached

    results: list[GeocodedLocation] = []
    provider = settings.GEOCODING_PROVIDER

    if settings.MAPBOX_ACCESS_TOKEN and provider != "nominatim":
        try:
            results = _geocode_mapbox(cleaned, limit)
        except requests.RequestException as exc:
            logger.warning("Mapbox geocoding failed, falling back to Nominatim: %s", exc)

    if not results:
        try:
            results = _geocode_nominatim(cleaned, limit)
        except requests.RequestException as exc:
            logger.error("Nominatim geocoding failed: %s", exc)
            raise GeocodingError("Unable to reach US geocoding service.") from exc

    serialized = [asdict(item) for item in results]
    if serialized:
        cache.set(key, serialized, timeout=settings.GEOCODING_CACHE_TTL_SECONDS)
    return serialized


def resolve_us_location(query: str) -> GeocodedLocation:
    matches = search_us_locations(query, limit=1)
    if not matches:
        raise GeocodingError(f"Could not find US location for '{query}'.")
    top = matches[0]
    return GeocodedLocation(
        label=top["label"],
        lat=float(top["lat"]),
        lon=float(top["lon"]),
        provider=top["provider"],
    )
