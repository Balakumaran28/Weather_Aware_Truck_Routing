import pytest
from routing.services.risk_engine import (
    RISK_HIGH,
    RISK_LOW,
    RISK_MODERATE,
    RISK_NO_TRAVEL,
    RISK_SEVERE,
    RISK_UNKNOWN,
    classify_rain_risk,
    classify_snow_risk,
    classify_wind_risk,
    cm_to_inches,
    evaluate_checkpoint_risk,
    kmh_to_mph,
    meters_to_miles,
    mm_to_inches,
    mps_to_mph,
)


@pytest.mark.parametrize(
    ("wind_mph", "load_lb", "expected"),
    [
        (0.0, 20000.0, RISK_LOW),
        (24.99, 50000.0, RISK_LOW),
        (25.0, 20000.0, RISK_MODERATE),
        (34.99, 50000.0, RISK_MODERATE),
        (35.0, 40000.0, RISK_HIGH),
        (44.99, 40000.0, RISK_HIGH),
        (35.0, 40001.0, RISK_SEVERE),
        (44.99, 45000.0, RISK_SEVERE),
        (45.0, 30000.0, RISK_SEVERE),
        (54.99, 30000.0, RISK_SEVERE),
        (45.0, 30001.0, RISK_NO_TRAVEL),
        (54.99, 35000.0, RISK_NO_TRAVEL),
        (55.0, 1000.0, RISK_NO_TRAVEL),
        (72.0, 80000.0, RISK_NO_TRAVEL),
        (None, 30000.0, RISK_UNKNOWN),
    ],
)
def test_wind_and_load_boundaries(wind_mph, load_lb, expected):
    risk, _ = classify_wind_risk(wind_mph, load_lb)
    assert risk == expected


@pytest.mark.parametrize(
    ("rain_in", "expected"),
    [
        (0.0, RISK_LOW),
        (0.09, RISK_LOW),
        (0.10, RISK_MODERATE),
        (0.24, RISK_MODERATE),
        (0.25, RISK_HIGH),
        (0.49, RISK_HIGH),
        (0.50, RISK_SEVERE),
        (1.00, RISK_SEVERE),
        (1.01, RISK_NO_TRAVEL),
        (None, RISK_UNKNOWN),
    ],
)
def test_rain_boundaries(rain_in, expected):
    risk, _ = classify_rain_risk(rain_in)
    assert risk == expected


@pytest.mark.parametrize(
    ("snow_in", "expected"),
    [
        (0.0, RISK_LOW),
        (0.49, RISK_LOW),
        (0.5, RISK_MODERATE),
        (0.99, RISK_MODERATE),
        (1.0, RISK_HIGH),
        (1.99, RISK_HIGH),
        (2.0, RISK_SEVERE),
        (3.0, RISK_SEVERE),
        (3.01, RISK_NO_TRAVEL),
        (None, RISK_UNKNOWN),
    ],
)
def test_snow_boundaries(snow_in, expected):
    risk, _ = classify_snow_risk(snow_in)
    assert risk == expected


def test_combined_risk_and_missing_data():
    res_high = evaluate_checkpoint_risk(36.0, 0.05, 0.1, 25000.0)
    assert res_high.combined_risk == RISK_HIGH
    assert res_high.load_escalated is False

    res_escalated = evaluate_checkpoint_risk(36.0, 0.05, 0.1, 45000.0)
    assert res_escalated.combined_risk == RISK_SEVERE
    assert res_escalated.load_escalated is True

    res_missing = evaluate_checkpoint_risk(None, 0.0, 0.0, 20000.0)
    assert res_missing.combined_risk == RISK_UNKNOWN
    assert res_missing.has_missing_data is True

    res_missing_with_no_travel = evaluate_checkpoint_risk(None, 1.5, 0.0, 20000.0)
    assert res_missing_with_no_travel.combined_risk == RISK_NO_TRAVEL
    assert res_missing_with_no_travel.has_missing_data is True


def test_unit_conversions():
    assert pytest.approx(mps_to_mph(10.0), rel=1e-4) == 22.36936
    assert pytest.approx(kmh_to_mph(100.0), rel=1e-4) == 62.13712
    assert pytest.approx(mm_to_inches(25.4), rel=1e-6) == 1.0
    assert pytest.approx(cm_to_inches(2.54), rel=1e-6) == 1.0
    assert pytest.approx(meters_to_miles(1609.344), rel=1e-6) == 1.0
