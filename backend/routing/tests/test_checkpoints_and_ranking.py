from datetime import datetime, timezone
import pytest
from routing.services.checkpoints import generate_route_checkpoints
from routing.services.risk_engine import compute_segment_miles, rank_routes
from routing.services.weather import match_weather_for_eta


def test_checkpoint_generation_intervals_and_etas():
    coords = [[-104.99, 39.74], [-100.0, 39.4], [-94.58, 39.10]]
    departure = datetime(2026, 12, 15, 12, 0, tzinfo=timezone.utc)

    for interval in (10, 25, 50):
        cps = generate_route_checkpoints(
            coords=coords,
            total_miles=600.0,
            total_duration_seconds=36000.0,
            departure_dt=departure,
            interval_miles=interval,
        )
        assert cps[0].mile_marker == 0.0
        assert cps[-1].mile_marker == 600.0
        assert cps[0].hours_from_departure == 0.0
        assert cps[-1].hours_from_departure == 10.0
        assert pytest.approx(sum(cp.segment_miles for cp in cps), abs=0.05) == 600.0


def test_compute_segment_miles_single_and_multiple():
    assert compute_segment_miles([0.0], 12.0) == [12.0]
    segs = compute_segment_miles([0.0, 25.0, 50.0, 60.0], 60.0)
    assert pytest.approx(sum(segs), abs=1e-4) == 60.0


def test_weather_timestamp_matching():
    forecast = {
        "unavailable": False,
        "hourly": [
            {
                "time_iso": "2026-12-15T12:00:00+00:00",
                "wind_mph": 15.0,
                "rain_in_hr": 0.0,
                "snow_in_hr": 0.0,
                "temperature_f": 45.0,
                "condition": "Clear",
            },
            {
                "time_iso": "2026-12-15T15:00:00+00:00",
                "wind_mph": 30.0,
                "rain_in_hr": 0.2,
                "snow_in_hr": 0.0,
                "temperature_f": 42.0,
                "condition": "Rain",
            },
        ],
    }

    matched = match_weather_for_eta(forecast, datetime(2026, 12, 15, 14, 15, tzinfo=timezone.utc))
    assert matched is not None
    assert matched["wind_mph"] == 30.0

    too_far = match_weather_for_eta(forecast, datetime(2026, 12, 16, 12, 0, tzinfo=timezone.utc))
    assert too_far is None


def test_route_ranking_lexicographical_and_no_travel_exclusion():
    routes = [
        {
            "id": "route-1",
            "name": "Route 1",
            "severe_miles": 0.0,
            "high_miles": 25.0,
            "average_risk_score": 1.8,
            "duration_minutes": 400.0,
            "no_travel_checkpoints": 1,
            "has_incomplete_weather": False,
        },
        {
            "id": "route-2",
            "name": "Route 2",
            "severe_miles": 10.0,
            "high_miles": 5.0,
            "average_risk_score": 1.5,
            "duration_minutes": 380.0,
            "no_travel_checkpoints": 0,
            "has_incomplete_weather": False,
        },
        {
            "id": "route-3",
            "name": "Route 3",
            "severe_miles": 10.0,
            "high_miles": 5.0,
            "average_risk_score": 1.5,
            "duration_minutes": 360.0,
            "no_travel_checkpoints": 0,
            "has_incomplete_weather": False,
        },
    ]
    rec_id, no_safe, ordered, _ = rank_routes(routes)
    assert no_safe is False
    assert rec_id == "route-3"
    assert ordered == ["route-3", "route-2"]


def test_all_routes_unsafe():
    routes = [
        {
            "id": "route-1",
            "name": "Route 1",
            "severe_miles": 0.0,
            "high_miles": 0.0,
            "average_risk_score": 5.0,
            "duration_minutes": 300.0,
            "no_travel_checkpoints": 2,
            "has_incomplete_weather": False,
        },
        {
            "id": "route-2",
            "name": "Route 2",
            "severe_miles": 25.0,
            "high_miles": 0.0,
            "average_risk_score": 4.2,
            "duration_minutes": 320.0,
            "no_travel_checkpoints": 1,
            "has_incomplete_weather": False,
        },
    ]
    rec_id, no_safe, ordered, explanation = rank_routes(routes)
    assert rec_id is None
    assert no_safe is True
    assert ordered == []
    assert "No safe route is available" in explanation
