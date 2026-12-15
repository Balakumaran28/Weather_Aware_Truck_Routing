import { describe, expect, it } from 'vitest'
import {
  classifyRainRisk,
  classifySnowRisk,
  classifyWindRisk,
  evaluateCheckpointForLoad,
  simulateRoutesForLoad,
} from '@/lib/riskCalculator'
import type { RouteAlternative } from '@/types/routing'

describe('riskCalculator', () => {
  it('classifies wind with load-dependent rules', () => {
    expect(classifyWindRisk(24, 20000)).toBe('LOW')
    expect(classifyWindRisk(30, 20000)).toBe('MODERATE')
    expect(classifyWindRisk(40, 40000)).toBe('HIGH')
    expect(classifyWindRisk(40, 41000)).toBe('SEVERE')
    expect(classifyWindRisk(48, 30000)).toBe('SEVERE')
    expect(classifyWindRisk(48, 31000)).toBe('NO_TRAVEL')
    expect(classifyWindRisk(55, 10000)).toBe('NO_TRAVEL')
    expect(classifyWindRisk(null, 20000)).toBe('UNKNOWN')
  })

  it('classifies rain and snow boundaries', () => {
    expect(classifyRainRisk(0.09)).toBe('LOW')
    expect(classifyRainRisk(0.1)).toBe('MODERATE')
    expect(classifyRainRisk(0.25)).toBe('HIGH')
    expect(classifyRainRisk(0.5)).toBe('SEVERE')
    expect(classifyRainRisk(1.01)).toBe('NO_TRAVEL')

    expect(classifySnowRisk(0.49)).toBe('LOW')
    expect(classifySnowRisk(0.5)).toBe('MODERATE')
    expect(classifySnowRisk(1.0)).toBe('HIGH')
    expect(classifySnowRisk(2.0)).toBe('SEVERE')
    expect(classifySnowRisk(3.1)).toBe('NO_TRAVEL')
  })

  it('never classifies missing weather as LOW', () => {
    const res = evaluateCheckpointForLoad(null, 0.0, 0.0, 20000)
    expect(res.combinedRisk).toBe('UNKNOWN')
  })

  it('re-ranks routes when simulated load weight increases', () => {
    const mockRoutes: RouteAlternative[] = [
      {
        id: 'route-1',
        name: 'Route 1',
        provider: 'osrm',
        distance_miles: 100,
        duration_seconds: 5400,
        duration_minutes: 90,
        geometry: { type: 'LineString', coordinates: [[-105, 39], [-104, 39]] },
        checkpoint_count: 1,
        severe_miles: 0,
        high_miles: 100,
        moderate_miles: 0,
        low_miles: 0,
        no_travel_miles: 0,
        unknown_miles: 0,
        no_travel_checkpoints: 0,
        unknown_checkpoints: 0,
        average_risk_score: 3,
        has_incomplete_weather: false,
        is_verified_safe: true,
        weather_completeness_pct: 100,
        is_recommended: true,
        safety_rank: 1,
        checkpoints: [
          {
            index: 0,
            lat: 39,
            lon: -105,
            grid_key: '39.00,-105.00',
            mile_marker: 0,
            segment_miles: 100,
            eta_iso: '2026-12-15T12:00:00Z',
            hours_from_departure: 0,
            wind_mph: 46,
            rain_in_hr: 0,
            snow_in_hr: 0,
            temperature_f: 40,
            condition: 'Windy',
            wind_risk: 'SEVERE',
            rain_risk: 'LOW',
            snow_risk: 'LOW',
            combined_risk: 'SEVERE',
            risk_score: 4,
            load_escalated: false,
            has_missing_data: false,
            reasons: [],
          },
        ],
      },
      {
        id: 'route-2',
        name: 'Route 2',
        provider: 'osrm',
        distance_miles: 120,
        duration_seconds: 6600,
        duration_minutes: 110,
        geometry: { type: 'LineString', coordinates: [[-105, 39], [-104, 38.5]] },
        checkpoint_count: 1,
        severe_miles: 0,
        high_miles: 0,
        moderate_miles: 120,
        low_miles: 0,
        no_travel_miles: 0,
        unknown_miles: 0,
        no_travel_checkpoints: 0,
        unknown_checkpoints: 0,
        average_risk_score: 2,
        has_incomplete_weather: false,
        is_verified_safe: true,
        weather_completeness_pct: 100,
        is_recommended: false,
        safety_rank: 2,
        checkpoints: [
          {
            index: 0,
            lat: 38.5,
            lon: -104,
            grid_key: '38.60,-104.00',
            mile_marker: 0,
            segment_miles: 120,
            eta_iso: '2026-12-15T12:00:00Z',
            hours_from_departure: 0,
            wind_mph: 28,
            rain_in_hr: 0,
            snow_in_hr: 0,
            temperature_f: 45,
            condition: 'Windy',
            wind_risk: 'MODERATE',
            rain_risk: 'LOW',
            snow_risk: 'LOW',
            combined_risk: 'MODERATE',
            risk_score: 2,
            load_escalated: false,
            has_missing_data: false,
            reasons: [],
          },
        ],
      },
    ]

    const light = simulateRoutesForLoad(mockRoutes, 25000)
    expect(light.summaries[0].isSafe).toBe(true)

    const heavy = simulateRoutesForLoad(mockRoutes, 35000)
    expect(heavy.summaries[0].isSafe).toBe(false)
    expect(heavy.recommendedRouteId).toBe('route-2')
  })
})
