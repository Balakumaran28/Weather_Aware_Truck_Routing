import pytest
import requests
import responses
from django.core.cache import cache
from rest_framework.test import APIClient


@pytest.fixture(autouse=True)
def clear_django_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
def test_health_endpoint():
    client = APIClient()
    resp = client.get("/api/health/")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


@pytest.mark.django_db
def test_analyze_input_validation():
    client = APIClient()
    resp = client.post(
        "/api/routes/analyze/",
        {
            "origin": "Denver, CO",
            "destination": "Kansas City, MO",
            "departure_date": "2026-12-15",
            "departure_time": "12:00",
            "load_weight_lb": -100,
            "checkpoint_interval_miles": 15,
        },
        format="json",
    )
    assert resp.status_code == 400
    assert "details" in resp.json()


@responses.activate
@pytest.mark.django_db
def test_geocode_endpoint_success_and_failure():
    responses.add(
        responses.GET,
        "https://nominatim.openstreetmap.org/search",
        json=[{"display_name": "Denver, Colorado, United States", "lat": "39.7392", "lon": "-104.9903"}],
        status=200,
    )
    client = APIClient()
    resp = client.get("/api/geocode/?q=Denver")
    assert resp.status_code == 200
    assert len(resp.json()["results"]) == 1

    cache.clear()
    responses.replace(
        responses.GET,
        "https://nominatim.openstreetmap.org/search",
        body=requests.Timeout("Timed out"),
    )
    resp_err = client.get("/api/geocode/?q=Boston")
    assert resp_err.status_code == 502


@responses.activate
@pytest.mark.django_db
def test_analyze_routes_with_mocked_apis_and_fallback():
    responses.add(
        responses.POST,
        "https://valhalla1.openstreetmap.de/route",
        status=503,
    )
    responses.add(
        responses.GET,
        "https://router.project-osrm.org/route/v1/driving/-104.9903,39.7392;-94.5786,39.0997",
        json={
            "code": "Ok",
            "routes": [
                {
                    "distance": 80467.2,
                    "duration": 3600.0,
                    "geometry": {
                        "type": "LineString",
                        "coordinates": [[-104.9903, 39.7392], [-99.5, 39.4], [-94.5786, 39.0997]],
                    },
                },
                {
                    "distance": 96560.6,
                    "duration": 4200.0,
                    "geometry": {
                        "type": "LineString",
                        "coordinates": [[-104.9903, 39.7392], [-99.5, 38.8], [-94.5786, 39.0997]],
                    },
                },
            ],
        },
        status=200,
    )

    responses.add(
        responses.GET,
        "https://api.open-meteo.com/v1/forecast",
        status=429,
    )

    responses.add(
        responses.GET,
        "https://api.met.no/weatherapi/locationforecast/2.0/compact",
        json={
            "properties": {
                "timeseries": [
                    {
                        "time": "2026-12-15T12:00:00Z",
                        "data": {
                            "instant": {"details": {"wind_speed": 5.0, "air_temperature": 10.0}},
                            "next_1_hours": {
                                "summary": {"symbol_code": "clearsky_day"},
                                "details": {"precipitation_amount": 0.0},
                            },
                        },
                    },
                    {
                        "time": "2026-12-15T13:00:00Z",
                        "data": {
                            "instant": {"details": {"wind_speed": 6.0, "air_temperature": 10.0}},
                            "next_1_hours": {
                                "summary": {"symbol_code": "clearsky_day"},
                                "details": {"precipitation_amount": 0.0},
                            },
                        },
                    },
                ]
            }
        },
        status=200,
    )

    client = APIClient()
    resp = client.post(
        "/api/routes/analyze/",
        {
            "origin": "Denver, CO",
            "destination": "Kansas City, MO",
            "origin_lat": 39.7392,
            "origin_lon": -104.9903,
            "destination_lat": 39.0997,
            "destination_lon": -94.5786,
            "departure_date": "2026-12-15",
            "departure_time": "12:00",
            "load_weight_lb": 35000,
            "checkpoint_interval_miles": 25,
        },
        format="json",
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["routes"]) == 2
    assert body["recommended_route_id"] == "route-1"
    assert body["no_safe_route"] is False
    assert "met.no" in body["metadata"]["weather_providers"]
