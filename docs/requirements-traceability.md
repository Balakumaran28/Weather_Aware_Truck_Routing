# RouteGuard Requirements Traceability Matrix

| Requirement | Implementation | Automated Test | Verification Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| US Origin & Destination input + geocoding | `frontend/src/components/RoutePlannerForm.tsx`, `backend/routing/services/geocoding.py` | `test_geocode_endpoint_success_and_failure`, `RoutePlannerForm.test.tsx` | Verified mocked + live Nominatim US geocoding | Complete |
| Departure date & time + load weight (lb) + interval (10/25/50 mi) | `frontend/src/components/RoutePlannerForm.tsx`, `backend/routing/serializers.py` | `test_analyze_input_validation`, `RoutePlannerForm.test.tsx` | Verified 400 validation + valid submission | Complete |
| Generate up to 3 route alternatives | `backend/routing/services/directions.py` | `test_directions.py`, `test_analyze_routes_with_mocked_apis_and_fallback` | Verified 3 distinct live Valhalla routes for Denver → Kansas City (604.74 mi, 614.20 mi, 635.53 mi) + 3/2/1/0 & duplicate rejection tests | Complete |
| Sample weather every 10 / 25 / 50 miles at checkpoint ETA | `backend/routing/services/checkpoints.py` | `test_checkpoint_generation_intervals_and_etas` | Verified 10/25/50 mi intervals and segment sums | Complete |
| Match weather forecast to checkpoint ETA | `backend/routing/services/weather.py` | `test_weather_timestamp_matching` | Verified ±3h matching and missing fallback | Complete |
| Exact Wind, Rain, Snow risk thresholds & unit conversions | `backend/routing/services/risk_engine.py`, `frontend/src/lib/riskCalculator.ts` | `test_risk_engine.py`, `riskCalculator.test.ts` | 37 parameterized boundary & conversion tests passed | Complete |
| Load-dependent wind rules (>30k lb / >40k lb) | `backend/routing/services/risk_engine.py`, `frontend/src/lib/riskCalculator.ts` | `test_wind_and_load_boundaries`, `riskCalculator.test.ts` | All load escalation boundaries passed | Complete |
| Combined risk (max of wind, rain, snow) & UNKNOWN for missing data | `backend/routing/services/risk_engine.py` | `test_combined_risk_and_missing_data` | Verified UNKNOWN never defaults to LOW | Complete |
| Exact lexicographical route recommendation & NO TRAVEL exclusion | `backend/routing/services/risk_engine.py` | `test_route_ranking_lexicographical_and_no_travel_exclusion`, `test_all_routes_unsafe` | Verified tie-breaking and all-unsafe handling | Complete |
| Interactive map with routes, checkpoints, heatmap & 0–48h slider | `frontend/src/components/RouteMap.tsx`, `frontend/src/components/ForecastSliderBar.tsx` | `frontend/e2e/routeguard.spec.ts`, live Playwright verification | Verified WebGL rendering, OSM tiles, zero console errors | Complete |
| Risk analytics, alerts, load what-if simulator & PDF export | `RiskAnalyticsPanel.tsx`, `WeatherAlertCenter.tsx`, `LoadWhatIfSimulator.tsx`, `pdfReport.ts` | `frontend/e2e/routeguard.spec.ts`, live Playwright verification | Verified all tabs, charts, and sliders | Complete |
