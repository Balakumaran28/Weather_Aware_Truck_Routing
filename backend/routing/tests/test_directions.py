import pytest
import responses
from django.core.cache import cache
from routing.services.directions import (
    DirectionsError,
    RouteOption,
    deduplicate_routes,
    fetch_route_alternatives,
)


@pytest.fixture(autouse=True)
def clear_cache():
    cache.clear()
    yield
    cache.clear()


def _make_valhalla_trip(length_miles: float, time_sec: float, coords: list[tuple[float, float]]) -> dict:
    def encode_polyline6(pts: list[tuple[float, float]]) -> str:
        out = []
        prev_lat = 0
        prev_lon = 0
        for lat, lon in pts:
            ilat = round(lat * 1e6)
            ilon = round(lon * 1e6)
            for val in (ilat - prev_lat, ilon - prev_lon):
                v = ~(val << 1) if val < 0 else (val << 1)
                while v >= 0x20:
                    out.append(chr((0x20 | (v & 0x1F)) + 63))
                    v >>= 5
                out.append(chr(v + 63))
            prev_lat = ilat
            prev_lon = ilon
        return "".join(out)

    return {
        "summary": {"length": length_miles, "time": time_sec},
        "legs": [{"shape": encode_polyline6(coords)}],
    }


@responses.activate
def test_three_distinct_alternatives_from_valhalla():
    responses.add(
        responses.POST,
        "https://valhalla1.openstreetmap.de/route",
        json={
            "trip": _make_valhalla_trip(604.7, 31600, [(39.7392, -104.9903), (39.3, -99.5), (39.0997, -94.5786)]),
            "alternates": [
                {"trip": _make_valhalla_trip(614.2, 34300, [(39.7392, -104.9903), (40.5, -99.5), (39.0997, -94.5786)])},
                {"trip": _make_valhalla_trip(635.5, 35400, [(39.7392, -104.9903), (38.2, -99.5), (39.0997, -94.5786)])},
            ],
        },
        status=200,
    )

    routes = fetch_route_alternatives(39.7392, -104.9903, 39.0997, -94.5786)
    assert len(routes) == 3
    assert [r["id"] for r in routes] == ["route-1", "route-2", "route-3"]
    assert [r["distance_miles"] for r in routes] == [604.7, 614.2, 635.5]
    assert all(r["provider"] == "valhalla" for r in routes)


@responses.activate
def test_two_available_alternatives():
    responses.add(
        responses.POST,
        "https://valhalla1.openstreetmap.de/route",
        json={
            "trip": _make_valhalla_trip(604.7, 31600, [(39.7392, -104.9903), (39.3, -99.5), (39.0997, -94.5786)]),
            "alternates": [
                {"trip": _make_valhalla_trip(680.9, 38000, [(39.7392, -104.9903), (41.0, -99.5), (39.0997, -94.5786)])},
            ],
        },
        status=200,
    )
    responses.add(
        responses.GET,
        "https://router.project-osrm.org/route/v1/driving/-104.9903,39.7392;-94.5786,39.0997",
        json={"code": "Ok", "routes": []},
        status=200,
    )

    routes = fetch_route_alternatives(39.7392, -104.9903, 39.0997, -94.5786)
    assert len(routes) == 2
    assert [r["id"] for r in routes] == ["route-1", "route-2"]


@responses.activate
def test_one_available_alternative():
    responses.add(
        responses.POST,
        "https://valhalla1.openstreetmap.de/route",
        json={
            "trip": _make_valhalla_trip(120.0, 7200, [(45.0, -93.0), (46.0, -94.0), (47.0, -95.0)]),
            "alternates": [],
        },
        status=200,
    )
    responses.add(
        responses.GET,
        "https://router.project-osrm.org/route/v1/driving/-93.0,45.0;-95.0,47.0",
        json={"code": "Ok", "routes": []},
        status=200,
    )

    routes = fetch_route_alternatives(45.0, -93.0, 47.0, -95.0)
    assert len(routes) == 1
    assert routes[0]["id"] == "route-1"


def test_duplicate_route_rejection():
    geom_a = {"type": "LineString", "coordinates": [[-104.99, 39.74], [-99.5, 39.4], [-94.58, 39.1]]}
    geom_b = {"type": "LineString", "coordinates": [[-104.99, 39.74], [-99.5, 38.2], [-94.58, 39.1]]}

    raw = [
        RouteOption("route-1", "Route 1", 600.0, 32000, 533.3, geom_a, "valhalla"),
        RouteOption("route-2", "Route 2", 600.2, 32050, 534.2, geom_a, "valhalla"),
        RouteOption("route-3", "Route 3", 635.0, 35000, 583.3, geom_b, "valhalla"),
    ]
    deduped = deduplicate_routes(raw)
    assert len(deduped) == 2
    assert [r.id for r in deduped] == ["route-1", "route-2"]
    assert deduped[1].distance_miles == 635.0


@responses.activate
def test_no_available_routes_raises_directions_error():
    responses.add(
        responses.POST,
        "https://valhalla1.openstreetmap.de/route",
        json={"error": "No path found"},
        status=400,
    )
    responses.add(
        responses.GET,
        "https://router.project-osrm.org/route/v1/driving/-104.9903,39.7392;-94.5786,39.0997",
        json={"code": "NoRoute", "routes": []},
        status=200,
    )

    with pytest.raises(DirectionsError):
        fetch_route_alternatives(39.7392, -104.9903, 39.0997, -94.5786)
