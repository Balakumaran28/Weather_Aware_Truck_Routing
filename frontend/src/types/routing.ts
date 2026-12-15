export type RiskLevel =
  | 'LOW'
  | 'MODERATE'
  | 'HIGH'
  | 'SEVERE'
  | 'NO_TRAVEL'
  | 'UNKNOWN'

export type CheckpointInterval = 10 | 25 | 50

export interface LocationPoint {
  label: string
  lat: number
  lon: number
  provider?: string
}

export interface CheckpointData {
  index: number
  lat: number
  lon: number
  grid_key: string
  mile_marker: number
  segment_miles: number
  eta_iso: string
  hours_from_departure: number
  wind_mph: number | null
  rain_in_hr: number | null
  snow_in_hr: number | null
  temperature_f: number | null
  condition: string
  wind_risk: RiskLevel
  rain_risk: RiskLevel
  snow_risk: RiskLevel
  combined_risk: RiskLevel
  risk_score: number | null
  load_escalated: boolean
  has_missing_data: boolean
  reasons: string[]
}

export interface GeoJsonLineString {
  type: 'LineString'
  coordinates: [number, number][]
}

export interface RouteAlternative {
  id: string
  name: string
  provider: string
  distance_miles: number
  duration_seconds: number
  duration_minutes: number
  geometry: GeoJsonLineString
  checkpoint_count: number
  severe_miles: number
  high_miles: number
  moderate_miles: number
  low_miles: number
  no_travel_miles: number
  unknown_miles: number
  no_travel_checkpoints: number
  unknown_checkpoints: number
  average_risk_score: number | null
  has_incomplete_weather: boolean
  is_verified_safe: boolean
  weather_completeness_pct: number
  is_recommended: boolean
  safety_rank: number | null
  checkpoints: CheckpointData[]
}

export interface WeatherAlertItem {
  route_id: string
  route_name: string
  checkpoint_index: number
  mile_marker: number
  eta_iso: string
  risk: RiskLevel
  wind_mph: number | null
  rain_in_hr: number | null
  snow_in_hr: number | null
  message: string
}

export interface CorridorForecastHour {
  offset_hour: number
  time_iso: string
  wind_mph: number | null
  rain_in_hr: number | null
  snow_in_hr: number | null
  temperature_f: number | null
  condition: string
}

export interface CorridorForecastCell {
  grid_key: string
  lat: number
  lon: number
  provider: string
  hours: CorridorForecastHour[]
}

export interface RouteAnalysisResponse {
  origin: LocationPoint
  destination: LocationPoint
  departure_iso: string
  load_weight_lb: number
  checkpoint_interval_miles: CheckpointInterval
  recommended_route_id: string | null
  no_safe_route: boolean
  recommendation_explanation: string
  routes: RouteAlternative[]
  alerts: WeatherAlertItem[]
  corridor_forecast_grid: CorridorForecastCell[]
  metadata: {
    weather_providers: string[]
    forecast_fetched_at_iso: string | null
    unique_grid_cells: number
    route_count: number
    route_availability_note?: string | null
  }
}

export interface RouteAnalyzePayload {
  origin: string
  destination: string
  departure_date: string
  departure_time: string
  load_weight_lb: number
  checkpoint_interval_miles: CheckpointInterval
  origin_lat?: number
  origin_lon?: number
  destination_lat?: number
  destination_lon?: number
}
