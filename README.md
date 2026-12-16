# RouteGuard — Smarter Routes. Safer Journeys.

Enterprise weather-aware truck routing and fleet dispatch safety platform built with **React**, **TypeScript**, **Tailwind CSS**, **Mapbox GL JS / MapLibre GL**, **Django**, **Django REST Framework**, and **PostgreSQL**.

---

## 1. Introduction

**RouteGuard** evaluates multiple highway route alternatives for commercial trucking corridors across the United States, samples weather conditions along each route at the truck's exact **Estimated Time of Arrival (ETA)**, applies **load-dependent wind and precipitation risk rules**, and recommends the safest dispatch route using deterministic lexicographical ranking.

## 2. Problem Statement

Conventional navigation engines optimize solely for distance or travel time, ignoring severe crosswinds, heavy rain, and snowstorms that a truck will encounter hours after departure. Heavy commercial loads are especially vulnerable to high crosswinds, creating rollover and jackknife hazards when dispatchers lack ETA-aligned corridor weather intelligence.

## 3. Objectives

- Evaluate up to **3 genuinely distinct US highway route alternatives**.
- Generate weather checkpoints every **10, 25, or 50 miles** along each route.
- Compute checkpoint ETAs and match hourly forecasts to each checkpoint's arrival time.
- Classify **Wind (mph)**, **Rain (in/hr)**, and **Snow (in/hr)** with load-dependent escalations.
- Recommend the safest route deterministically while excluding `NO TRAVEL` routes.
- Visualize all routes, checkpoints, and a **0–48-hour corridor weather heatmap** on an interactive map.

## 4. Key Features

- **3-Route Corridor Comparison**: Side-by-side comparison of distance, travel time, SEVERE/HIGH/MODERATE/LOW/NO TRAVEL miles, average risk score, and weather data completeness.
- **Interactive Corridor Map**: Differentiated route lines, origin/destination markers, color-coded risk checkpoints, click-to-inspect popups, fit-to-route, and zoom controls.
- **0–48 Hour Forecast Slider & Heatmap**: Smoothly scrub forecast hours (`+0h` to `+48h`) and switch heatmap layers (`Combined`, `Wind`, `Precipitation`) with zero extra API calls.
- **Checkpoint Inspector**: Detailed wind, rain, snow, ETA, and load-escalation breakdown for every checkpoint.
- **Risk Analytics & Route Safety Timeline**: Interactive Recharts visualizations of risk-mile exposure and mile-by-mile risk/wind profiles.
- **Weather Alert Center**: Filterable list of `NO TRAVEL`, `SEVERE`, `HIGH`, and `UNKNOWN` checkpoints with one-click map jump.
- **Load Weight What-If Simulator**: Interactive `5,000–80,000 lb` slider demonstrating real-time wind-load escalations and route re-ranking.
- **PDF Route Safety Report**: One-click export of trip parameters, recommendation rationale, route comparison, and flagged checkpoints.

---

## 5. Screenshots

### Dispatch Dashboard & Route Planner
![RouteGuard Dashboard](docs/screenshots/dashboard.png)

### Three-Route Comparison & Recommendation
![Route Comparison](docs/screenshots/route-comparison.png)

### Interactive Map & Checkpoints
![Interactive Map](docs/screenshots/interactive-map.png)

### Checkpoint Inspector Details
![Checkpoint Details](docs/screenshots/checkpoint-details.png)

### 0–48 Hour Forecast Slider & Weather Heatmap
![Weather Heatmap](docs/screenshots/weather-heatmap.png)

### Risk Analytics & Safety Timeline
![Risk Analysis](docs/screenshots/risk-analysis.png)

### Load Weight What-If Simulator
![Load What-If Simulator](docs/screenshots/what-if-simulator.png)

### Responsive Mobile View
![Mobile View](docs/screenshots/mobile-view.png)

---

## 6. Application Navigation Guide

1. **Open the application** in your browser (`http://127.0.0.1:5173` locally).
2. **Enter US Origin and Destination** (or click a 1-click corridor preset such as `Denver → Kansas City`). Select from autocomplete suggestions or type a US city/state.
3. **Choose Departure Date and Time (UTC)**.
4. **Enter Truck Load Weight** in pounds (`lb`).
5. **Select Checkpoint Interval**: `10 mi`, `25 mi`, or `50 mi`.
6. **Click `Analyze Safest Routes`** to generate route alternatives and corridor weather.
7. **Compare Routes** in the comparison cards and review the **Recommended Route** banner.
8. **Inspect the Interactive Map**: Click any route line to switch routes, or click any checkpoint dot to open its popup.
9. **Use the Checkpoint Inspector** table on the right to inspect Wind, Rain, Snow, ETA, and load-escalation reasons at any mile marker.
10. **Operate the 0–48 Hour Forecast Slider** to scrub future corridor weather and toggle `Combined`, `Wind`, or `Precipitation` heatmap layers.
11. **Review Risk Analytics, Weather Alerts, and Load What-If Simulator** tabs below the map.
12. **Click `Export PDF`** in the top bar to download a formatted Route Safety Report.

---

## 7. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Radix UI, Lucide Icons, Recharts, jsPDF |
| **Mapping** | Mapbox GL JS (with Mapbox token) + MapLibre GL JS & OpenStreetMap (token-free fallback) |
| **Backend** | Python 3.12 (Vercel Python Functions), Django 5.2, Django REST Framework, WhiteNoise |
| **Database** | Supabase PostgreSQL (production via `DATABASE_URL`) / SQLite (local `DEBUG=True` only) |
| **External APIs** | Valhalla / OSRM / Mapbox Directions, Nominatim / Mapbox Geocoding, Open-Meteo / MET Norway |
| **Testing** | Pytest, pytest-django, responses, Vitest, React Testing Library, Playwright |

---

## 8. System Architecture

```mermaid
flowchart LR
    U[Dispatcher Browser] --> FE[React + Vite + TypeScript]
    FE -->|REST JSON| API[Django + DRF Backend]
    API --> GEO[Geocoding Service: Mapbox / Nominatim]
    API --> DIR[Directions Service: Mapbox / OSRM]
    API --> WX[Weather Service: Open-Meteo / MET Norway]
    API --> RE[Risk Engine & Lexicographical Ranker]
    API --> DB[(PostgreSQL / SQLite)]
```

---

## 9. Project Folder Structure

```text
Weather_Aware_Truck_Routing/
├── backend/
│   ├── routeguard/          # Django settings, root URLs, WSGI/ASGI
│   ├── routing/
│   │   ├── services/        # risk_engine.py, checkpoints.py, geocoding.py, directions.py, weather.py, analysis.py
│   │   ├── tests/           # Pytest unit and API integration tests
│   │   ├── models.py
│   │   ├── serializers.py
│   │   ├── urls.py
│   │   └── views.py
│   ├── manage.py
│   ├── pytest.ini
│   ├── requirements.txt
│   └── vercel.json
├── frontend/
│   ├── e2e/                 # Playwright end-to-end tests
│   ├── src/
│   │   ├── components/      # RoutePlannerForm, RouteMap, RouteComparisonPanel, CheckpointInspector, etc.
│   │   ├── lib/             # api.ts, riskCalculator.ts, pdfReport.ts, utils.ts
│   │   ├── types/           # routing.ts
│   │   └── App.tsx
│   ├── playwright.config.ts
│   ├── vercel.json
│   ├── vite.config.ts
│   └── vitest.config.ts
├── docs/
│   ├── screenshots/         # Verified UI screenshots
│   └── requirements-traceability.md
├── .env.example
├── .gitignore
└── README.md
```

---

## 10. Methodology & Exact Risk Rules

### Checkpoint Generation & ETA Calculation
- Route polylines (`LineString`) are traversed using cumulative **Haversine** great-circle distances.
- Checkpoints are interpolated at `0`, `interval`, `2 * interval`, ..., and `total_miles`.
- Each checkpoint `i` covers the midpoint-bounded segment `[mid(i-1, i), mid(i, i+1)]` so segment miles sum exactly to `total_miles`.
- Checkpoint ETA is computed as: `departure_dt + total_duration * (mile_marker / total_miles)`.

### Weather Data & Unit Conversions
- Coordinates are snapped to a `0.2°` spatial grid to deduplicate overlapping route segments and avoid per-checkpoint API calls.
- Forecasts are cached for `WEATHER_CACHE_TTL_SECONDS` (default `900s`).
- All measurements are normalized to **mph** (wind) and **in/hr** (rain and snow).
- Missing weather metrics are classified as `UNKNOWN` (never `LOW`) and disclosed as incomplete.

### Exact Weather Thresholds

| Condition | LOW | MODERATE | HIGH | SEVERE | NO TRAVEL |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Wind** | `< 25 mph` | `25–34 mph` | `35–44 mph` | `45–54 mph` | `>= 55 mph` |
| **Rain** | `< 0.10 in/hr` | `0.10–0.24 in/hr` | `0.25–0.49 in/hr` | `0.50–1.00 in/hr` | `> 1.00 in/hr` |
| **Snow** | `< 0.5 in/hr` | `0.5–0.9 in/hr` | `1.0–1.9 in/hr` | `2.0–3.0 in/hr` | `> 3.0 in/hr` |

### Load-Dependent Wind Rules
- `Wind >= 55 mph`: **NO TRAVEL** for any load weight.
- `Wind 45–54 mph` + `Load > 30,000 lb`: **NO TRAVEL**.
- `Wind 35–44 mph` + `Load > 40,000 lb`: **SEVERE**.

### Combined Risk & Route Recommendation Algorithm
- Combined checkpoint risk is the highest risk among Wind, Rain, and Snow (`LOW < MODERATE < HIGH < SEVERE < NO TRAVEL`), or `UNKNOWN` if any required metric is missing without a `NO TRAVEL` trigger.
- Any route containing one or more `NO TRAVEL` checkpoints is excluded from safe recommendations.
- Safe routes are ranked lexicographically in exact order:
  1. **Fewest `SEVERE` miles**
  2. **Fewest `HIGH` miles**
  3. **Lowest distance-weighted average risk score**
  4. **Shortest travel time**
- If every route contains `NO TRAVEL` conditions, RouteGuard displays that **no safe route is available**.

---

## 11. Backend API Documentation

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/health/` | `GET` | Service health check (`200 OK`) |
| `/api/geocode/?q=<query>` | `GET` | US location autocomplete via Mapbox / Nominatim |
| `/api/routes/analyze/` | `POST` | Full 3-route weather analysis, ranking, alerts, and 0–48h grid |
| `/api/routes/recent/` | `GET` | Last 10 route analysis audit records |

---

## 12. Installation & Local Startup

### Prerequisites
- Python `3.10+`
- Node.js `20+` and npm
- PostgreSQL (optional locally; SQLite fallback is used if `DATABASE_URL` is unset)

### Environment Variables
Copy `.env.example` to `.env` in the repository root and configure:
- `DJANGO_SECRET_KEY`: Random secret key
- `DJANGO_DEBUG`: `True` for local development, `False` in production
- `DATABASE_URL`: PostgreSQL connection string (e.g., `postgres://user:pass@localhost:5432/routeguard`)
- `MAPBOX_ACCESS_TOKEN` / `VITE_MAPBOX_ACCESS_TOKEN`: Optional Mapbox token (OSRM/Nominatim/MapLibre+OSM fallback works with no token)

### Backend Setup & Startup
```powershell
python -m venv backend\.venv
backend\.venv\Scripts\pip.exe install -r backend\requirements.txt
backend\.venv\Scripts\python.exe backend\manage.py migrate
backend\.venv\Scripts\python.exe backend\manage.py runserver 127.0.0.1:8000
```

### Frontend Setup & Startup
```powershell
cd frontend
npm install
npm run dev -- --port 5173 --host 127.0.0.1
```

---

## 13. Testing Guide & Verified Results

### Backend Tests (Pytest)
```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```
- **Observed Result**: `55 passed` (wind/rain/snow boundaries, load escalations, unit conversions, checkpoint intervals & ETAs, timestamp matching, lexicographical ranking, `NO TRAVEL` exclusion, 3/2/1/0 route alternatives & duplicate rejection, Vercel WSGI/config/requirements/health DB checks, input validation, mocked API & fallback behavior).

### Frontend Unit & Component Tests (Vitest)
```powershell
cd frontend
npm test
```
- **Observed Result**: `5 passed` (`riskCalculator.test.ts` and `RoutePlannerForm.test.tsx`).

### End-to-End Tests (Playwright)
```powershell
cd frontend
npm run test:e2e
```
- **Observed Result**: `1 passed` (complete workflow from landing page to route analysis, map rendering, checkpoint inspector, weather alerts, and load what-if simulator).

---

## 14. Vercel + Supabase Deployment Guide

RouteGuard uses a **Vercel-only** zero-cost hosting architecture with **two Vercel projects** connected to the same GitHub repository (`Balakumaran28/Weather_Aware_Truck_Routing`) and your existing **Supabase PostgreSQL** database.

### 1. Supabase Database Configuration
1. Open your existing **Supabase** project dashboard.
2. Navigate to **Connect** (or **Project Settings → Database → Connection String**).
3. Select the **Transaction Pooler** (port `6543`, recommended for serverless functions) and copy the URI:
   `postgresql://postgres.<project-ref>:<db-password>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require`
4. Run Django migrations against Supabase once from your local machine before or right after deploying:
   ```powershell
   $env:DATABASE_URL="postgresql://postgres.<project-ref>:<db-password>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require"
   backend\.venv\Scripts\python.exe backend\manage.py migrate
   ```

### 2. Backend Vercel Project (`routeguard-backend`)
1. In the **Vercel Dashboard**, click **Add New → Project** and import `Balakumaran28/Weather_Aware_Truck_Routing`.
2. Set **Root Directory** to `backend`.
3. Leave **Framework Preset** as `Other` (uses `backend/vercel.json` with `@vercel/python` and `routeguard/wsgi.py`).
4. Add the following **Environment Variables**:
   - `DJANGO_SECRET_KEY`: Strong random secret string
   - `DJANGO_DEBUG`: `False`
   - `DJANGO_ALLOWED_HOSTS`: `<your-backend>.vercel.app`
   - `DATABASE_URL`: Supabase Transaction Pooler URI (`?sslmode=require`)
   - `CORS_ALLOWED_ORIGINS`: `https://<your-frontend>.vercel.app` (update after deploying frontend)
   - `CSRF_TRUSTED_ORIGINS`: `https://<your-frontend>.vercel.app,https://<your-backend>.vercel.app`
   - `REQUEST_TIMEOUT_SECONDS`: `6`
   - `MAPBOX_ACCESS_TOKEN`: Optional
5. Deploy and note the backend URL (e.g., `https://routeguard-api.vercel.app`).

### 3. Frontend Vercel Project (`routeguard-frontend`)
1. Click **Add New → Project** again and import the same GitHub repository.
2. Set **Root Directory** to `frontend`.
3. **Framework Preset**: `Vite`
4. **Build Command**: `npm run build`
5. **Output Directory**: `dist`
6. Add **Environment Variables**:
   - `VITE_API_BASE_URL`: `https://<your-backend>.vercel.app/api`
   - `VITE_MAPBOX_ACCESS_TOKEN`: Optional
7. Deploy, then update `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` on the backend Vercel project with your exact frontend `.vercel.app` URL and redeploy the backend.

### 4. Testing Deployed Endpoints
```bash
curl https://<your-backend>.vercel.app/api/health/
# Expected: {"status":"ok","service":"routeguard-api","database":"connected"}

curl "https://<your-backend>.vercel.app/api/geocode/?q=Denver"
```

### 5. Known Vercel Hobby Limitations
- **Execution Timeout**: Vercel Hobby functions have a `10s` default execution limit (configurable up to `60s` with Fluid Compute). External API timeouts are tuned to `6s`, and the frontend automatically retries once on `502/503/504` cold starts.
- **Ephemeral Filesystem & Per-Instance Cache**: `LocMemCache` is per-warm-container and does not persist across cold starts; SQLite is disabled in production (`DJANGO_DEBUG=False`).
- **Bundle Size**: Backend `requirements.txt` is kept minimal (`~16` pure-Python/wheel packages) to stay well under Vercel's serverless bundle limit.

### 6. Troubleshooting Common Deployment Failures
- **`500` or `ImproperlyConfigured` on backend**: Verify `DATABASE_URL` and `DJANGO_SECRET_KEY` are set and `DJANGO_DEBUG=False`.
- **`DisallowedHost` (`400`)**: Add the exact `.vercel.app` domain (without `https://`) to `DJANGO_ALLOWED_HOSTS`.
- **CORS blocked in browser**: Ensure `CORS_ALLOWED_ORIGINS` includes `https://<your-frontend>.vercel.app` with no trailing slash.
- **`503` on `/api/health/`**: Verify Supabase Transaction Pooler URL, password, and `?sslmode=require`.

## 15. Known Limitations & Future Improvements

- Public routing engines (Valhalla / OSRM) may return fewer than 3 alternatives on corridors with limited parallel highways; RouteGuard deduplicates routes and discloses when fewer than 3 distinct corridors exist. Configuring `MAPBOX_ACCESS_TOKEN` enables Mapbox Directions & Vector Tiles.
- Future enhancements include live weigh-station/bridge clearance overlays, multi-stop HOS (Hours of Service) rest-break scheduling, and persistent user fleet profiles.

---

## 16. Author & Repository

- **Author**: Balakumaran S S (`Balakumaran28`)
- **Repository**: [https://github.com/Balakumaran28/Weather_Aware_Truck_Routing](https://github.com/Balakumaran28/Weather_Aware_Truck_Routing)
