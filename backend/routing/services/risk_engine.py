from dataclasses import dataclass
from typing import Optional

RISK_LOW = "LOW"
RISK_MODERATE = "MODERATE"
RISK_HIGH = "HIGH"
RISK_SEVERE = "SEVERE"
RISK_NO_TRAVEL = "NO_TRAVEL"
RISK_UNKNOWN = "UNKNOWN"

RISK_RANK: dict[str, int] = {
    RISK_LOW: 1,
    RISK_MODERATE: 2,
    RISK_HIGH: 3,
    RISK_SEVERE: 4,
    RISK_NO_TRAVEL: 5,
}

RISK_LABELS: dict[str, str] = {
    RISK_LOW: "LOW",
    RISK_MODERATE: "MODERATE",
    RISK_HIGH: "HIGH",
    RISK_SEVERE: "SEVERE",
    RISK_NO_TRAVEL: "NO TRAVEL",
    RISK_UNKNOWN: "UNKNOWN",
}


def mps_to_mph(mps: float) -> float:
    return mps * 2.23693629


def kmh_to_mph(kmh: float) -> float:
    return kmh * 0.62137119


def mm_to_inches(mm: float) -> float:
    return mm / 25.4


def cm_to_inches(cm: float) -> float:
    return cm / 2.54


def meters_to_miles(meters: float) -> float:
    return meters / 1609.344


def classify_wind_risk(wind_mph: Optional[float], load_weight_lb: float) -> tuple[str, list[str]]:
    if wind_mph is None:
        return RISK_UNKNOWN, []

    reasons: list[str] = []
    if wind_mph >= 55.0:
        reasons.append("Wind >= 55 mph triggers NO TRAVEL for all loads")
        return RISK_NO_TRAVEL, reasons

    if wind_mph >= 45.0:
        if load_weight_lb > 30000.0:
            reasons.append("Wind 45-54 mph with load > 30,000 lb escalates to NO TRAVEL")
            return RISK_NO_TRAVEL, reasons
        reasons.append("Wind 45-54 mph classified as SEVERE")
        return RISK_SEVERE, reasons

    if wind_mph >= 35.0:
        if load_weight_lb > 40000.0:
            reasons.append("Wind 35-44 mph with load > 40,000 lb escalates to SEVERE")
            return RISK_SEVERE, reasons
        reasons.append("Wind 35-44 mph classified as HIGH")
        return RISK_HIGH, reasons

    if wind_mph >= 25.0:
        reasons.append("Wind 25-34 mph classified as MODERATE")
        return RISK_MODERATE, reasons

    return RISK_LOW, reasons


def classify_rain_risk(rain_in_hr: Optional[float]) -> tuple[str, list[str]]:
    if rain_in_hr is None:
        return RISK_UNKNOWN, []

    if rain_in_hr > 1.00:
        return RISK_NO_TRAVEL, ["Rain > 1.00 in/hr triggers NO TRAVEL"]
    if rain_in_hr >= 0.50:
        return RISK_SEVERE, ["Rain 0.50-1.00 in/hr classified as SEVERE"]
    if rain_in_hr >= 0.25:
        return RISK_HIGH, ["Rain 0.25-0.50 in/hr classified as HIGH"]
    if rain_in_hr >= 0.10:
        return RISK_MODERATE, ["Rain 0.10-0.25 in/hr classified as MODERATE"]
    return RISK_LOW, []


def classify_snow_risk(snow_in_hr: Optional[float]) -> tuple[str, list[str]]:
    if snow_in_hr is None:
        return RISK_UNKNOWN, []

    if snow_in_hr > 3.0:
        return RISK_NO_TRAVEL, ["Snow > 3.0 in/hr triggers NO TRAVEL"]
    if snow_in_hr >= 2.0:
        return RISK_SEVERE, ["Snow 2.0-3.0 in/hr classified as SEVERE"]
    if snow_in_hr >= 1.0:
        return RISK_HIGH, ["Snow 1.0-2.0 in/hr classified as HIGH"]
    if snow_in_hr >= 0.5:
        return RISK_MODERATE, ["Snow 0.5-1.0 in/hr classified as MODERATE"]
    return RISK_LOW, []


@dataclass(frozen=True)
class CheckpointRiskResult:
    wind_risk: str
    rain_risk: str
    snow_risk: str
    combined_risk: str
    risk_score: Optional[int]
    load_escalated: bool
    has_missing_data: bool
    reasons: list[str]


def evaluate_checkpoint_risk(
    wind_mph: Optional[float],
    rain_in_hr: Optional[float],
    snow_in_hr: Optional[float],
    load_weight_lb: float,
) -> CheckpointRiskResult:
    wind_risk, wind_reasons = classify_wind_risk(wind_mph, load_weight_lb)
    rain_risk, rain_reasons = classify_rain_risk(rain_in_hr)
    snow_risk, snow_reasons = classify_snow_risk(snow_in_hr)

    load_escalated = False
    if wind_mph is not None:
        if 45.0 <= wind_mph < 55.0 and load_weight_lb > 30000.0:
            load_escalated = True
        elif 35.0 <= wind_mph < 45.0 and load_weight_lb > 40000.0:
            load_escalated = True

    component_risks = [wind_risk, rain_risk, snow_risk]
    has_missing_data = any(risk == RISK_UNKNOWN for risk in component_risks)

    reasons = [*wind_reasons, *rain_reasons, *snow_reasons]

    if RISK_NO_TRAVEL in component_risks:
        combined = RISK_NO_TRAVEL
    elif has_missing_data:
        combined = RISK_UNKNOWN
        reasons.append("Incomplete weather data; classified as UNKNOWN")
    else:
        combined = max(component_risks, key=lambda r: RISK_RANK[r])

    score = RISK_RANK.get(combined)
    return CheckpointRiskResult(
        wind_risk=wind_risk,
        rain_risk=rain_risk,
        snow_risk=snow_risk,
        combined_risk=combined,
        risk_score=score,
        load_escalated=load_escalated,
        has_missing_data=has_missing_data,
        reasons=reasons,
    )


def compute_segment_miles(mile_markers: list[float], total_miles: float) -> list[float]:
    count = len(mile_markers)
    if count == 0:
        return []
    if count == 1:
        return [round(total_miles, 4)]

    segments: list[float] = []
    for idx in range(count):
        if idx == 0:
            start = 0.0
            end = (mile_markers[0] + mile_markers[1]) / 2.0
        elif idx == count - 1:
            start = (mile_markers[idx - 1] + mile_markers[idx]) / 2.0
            end = total_miles
        else:
            start = (mile_markers[idx - 1] + mile_markers[idx]) / 2.0
            end = (mile_markers[idx] + mile_markers[idx + 1]) / 2.0
        segments.append(max(0.0, round(end - start, 4)))
    return segments


def rank_routes(route_summaries: list[dict]) -> tuple[Optional[str], bool, list[str], str]:
    safe_candidates = [
        route for route in route_summaries if route["no_travel_checkpoints"] == 0
    ]

    if not safe_candidates:
        return (
            None,
            True,
            [],
            "No safe route is available. All route alternatives contain NO TRAVEL weather conditions.",
        )

    def sort_key(route: dict) -> tuple[float, float, float, float]:
        avg_risk = route["average_risk_score"]
        effective_avg = avg_risk if avg_risk is not None else float("inf")
        return (
            round(route["severe_miles"], 4),
            round(route["high_miles"], 4),
            round(effective_avg, 6),
            round(route["duration_minutes"], 2),
        )

    ordered = sorted(safe_candidates, key=sort_key)
    recommended = ordered[0]
    ordered_ids = [r["id"] for r in ordered]

    explanation = (
        f"{recommended['name']} is recommended with "
        f"{recommended['severe_miles']:.1f} SEVERE miles, "
        f"{recommended['high_miles']:.1f} HIGH miles, "
        f"average risk score {recommended['average_risk_score']:.2f}/5.00, "
        f"and {recommended['duration_minutes']:.0f} min estimated travel time."
    )
    if recommended["has_incomplete_weather"]:
        explanation += " Note: some checkpoints have incomplete weather data."

    return recommended["id"], False, ordered_ids, explanation
