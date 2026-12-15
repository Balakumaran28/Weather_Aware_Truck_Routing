import math
from dataclasses import dataclass
from datetime import datetime, timedelta
from routing.services.risk_engine import compute_segment_miles

EARTH_RADIUS_MILES = 3958.7613


@dataclass(frozen=True)
class GeneratedCheckpoint:
    index: int
    lat: float
    lon: float
    mile_marker: float
    segment_miles: float
    eta_iso: str
    eta_dt: datetime
    hours_from_departure: float


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return EARTH_RADIUS_MILES * c


def _build_cumulative_distances(coords: list[list[float]]) -> list[float]:
    cumulative = [0.0]
    for i in range(1, len(coords)):
        lon1, lat1 = coords[i - 1][0], coords[i - 1][1]
        lon2, lat2 = coords[i][0], coords[i][1]
        cumulative.append(cumulative[-1] + haversine_miles(lat1, lon1, lat2, lon2))
    return cumulative


def _interpolate_at_distance(
    coords: list[list[float]],
    cumulative: list[float],
    target_miles: float,
) -> tuple[float, float]:
    if target_miles <= 0.0:
        return coords[0][1], coords[0][0]
    total_geo_miles = cumulative[-1]
    if target_miles >= total_geo_miles:
        return coords[-1][1], coords[-1][0]

    low = 0
    high = len(cumulative) - 1
    while low + 1 < high:
        mid = (low + high) // 2
        if cumulative[mid] <= target_miles:
            low = mid
        else:
            high = mid

    seg_start = cumulative[low]
    seg_end = cumulative[low + 1]
    seg_len = seg_end - seg_start
    if seg_len <= 1e-9:
        return coords[low][1], coords[low][0]

    fraction = (target_miles - seg_start) / seg_len
    lon1, lat1 = coords[low][0], coords[low][1]
    lon2, lat2 = coords[low + 1][0], coords[low + 1][1]
    lat = lat1 + fraction * (lat2 - lat1)
    lon = lon1 + fraction * (lon2 - lon1)
    return lat, lon


def generate_route_checkpoints(
    coords: list[list[float]],
    total_miles: float,
    total_duration_seconds: float,
    departure_dt: datetime,
    interval_miles: int,
) -> list[GeneratedCheckpoint]:
    if not coords:
        return []

    cumulative = _build_cumulative_distances(coords)
    geo_total = cumulative[-1]
    effective_total = total_miles if total_miles > 0.0 else geo_total

    target_markers: list[float] = [0.0]
    if effective_total > 0.0:
        current = float(interval_miles)
        while current < effective_total - 0.5:
            target_markers.append(round(current, 3))
            current += float(interval_miles)
        target_markers.append(round(effective_total, 3))

    segment_lengths = compute_segment_miles(target_markers, effective_total)
    checkpoints: list[GeneratedCheckpoint] = []

    for idx, marker in enumerate(target_markers):
        geo_target = (marker / effective_total) * geo_total if effective_total > 0.0 else 0.0
        lat, lon = _interpolate_at_distance(coords, cumulative, geo_target)
        fraction = (marker / effective_total) if effective_total > 0.0 else 0.0
        eta_seconds = total_duration_seconds * fraction
        eta_dt = departure_dt + timedelta(seconds=eta_seconds)
        checkpoints.append(
            GeneratedCheckpoint(
                index=idx,
                lat=round(lat, 5),
                lon=round(lon, 5),
                mile_marker=round(marker, 2),
                segment_miles=segment_lengths[idx],
                eta_iso=eta_dt.isoformat(),
                eta_dt=eta_dt,
                hours_from_departure=round(eta_seconds / 3600.0, 2),
            )
        )

    return checkpoints
