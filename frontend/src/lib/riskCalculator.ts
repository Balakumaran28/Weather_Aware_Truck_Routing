import type { CheckpointData, RiskLevel, RouteAlternative } from '@/types/routing'

const RISK_RANK: Record<Exclude<RiskLevel, 'UNKNOWN'>, number> = {
  LOW: 1,
  MODERATE: 2,
  HIGH: 3,
  SEVERE: 4,
  NO_TRAVEL: 5,
}

export function classifyWindRisk(windMph: number | null, loadWeightLb: number): RiskLevel {
  if (windMph === null) return 'UNKNOWN'
  if (windMph >= 55) return 'NO_TRAVEL'
  if (windMph >= 45) return loadWeightLb > 30000 ? 'NO_TRAVEL' : 'SEVERE'
  if (windMph >= 35) return loadWeightLb > 40000 ? 'SEVERE' : 'HIGH'
  if (windMph >= 25) return 'MODERATE'
  return 'LOW'
}

export function classifyRainRisk(rainInHr: number | null): RiskLevel {
  if (rainInHr === null) return 'UNKNOWN'
  if (rainInHr > 1.0) return 'NO_TRAVEL'
  if (rainInHr >= 0.5) return 'SEVERE'
  if (rainInHr >= 0.25) return 'HIGH'
  if (rainInHr >= 0.1) return 'MODERATE'
  return 'LOW'
}

export function classifySnowRisk(snowInHr: number | null): RiskLevel {
  if (snowInHr === null) return 'UNKNOWN'
  if (snowInHr > 3.0) return 'NO_TRAVEL'
  if (snowInHr >= 2.0) return 'SEVERE'
  if (snowInHr >= 1.0) return 'HIGH'
  if (snowInHr >= 0.5) return 'MODERATE'
  return 'LOW'
}

export function evaluateCheckpointForLoad(
  windMph: number | null,
  rainInHr: number | null,
  snowInHr: number | null,
  loadWeightLb: number
): {
  windRisk: RiskLevel
  rainRisk: RiskLevel
  snowRisk: RiskLevel
  combinedRisk: RiskLevel
  riskScore: number | null
  loadEscalated: boolean
} {
  const windRisk = classifyWindRisk(windMph, loadWeightLb)
  const rainRisk = classifyRainRisk(rainInHr)
  const snowRisk = classifySnowRisk(snowInHr)

  const loadEscalated =
    windMph !== null &&
    ((windMph >= 45 && windMph < 55 && loadWeightLb > 30000) ||
      (windMph >= 35 && windMph < 45 && loadWeightLb > 40000))

  const parts = [windRisk, rainRisk, snowRisk]
  let combinedRisk: RiskLevel

  if (parts.includes('NO_TRAVEL')) {
    combinedRisk = 'NO_TRAVEL'
  } else if (parts.includes('UNKNOWN')) {
    combinedRisk = 'UNKNOWN'
  } else {
    combinedRisk = (parts as Exclude<RiskLevel, 'UNKNOWN'>[]).reduce((best, curr) =>
      RISK_RANK[curr] > RISK_RANK[best] ? curr : best
    )
  }

  const riskScore = combinedRisk === 'UNKNOWN' ? null : RISK_RANK[combinedRisk]
  return { windRisk, rainRisk, snowRisk, combinedRisk, riskScore, loadEscalated }
}

export interface SimulatedRouteSummary {
  id: string
  name: string
  severeMiles: number
  highMiles: number
  noTravelCheckpoints: number
  averageRiskScore: number | null
  durationMinutes: number
  isSafe: boolean
  isRecommended: boolean
}

export function simulateRoutesForLoad(
  routes: RouteAlternative[],
  loadWeightLb: number
): {
  summaries: SimulatedRouteSummary[]
  recommendedRouteId: string | null
  noSafeRoute: boolean
} {
  const summaries: SimulatedRouteSummary[] = routes.map((route) => {
    let severeMiles = 0
    let highMiles = 0
    let noTravelCheckpoints = 0
    let weightedSum = 0
    let knownMiles = 0

    route.checkpoints.forEach((cp: CheckpointData) => {
      const evaluated = evaluateCheckpointForLoad(
        cp.wind_mph,
        cp.rain_in_hr,
        cp.snow_in_hr,
        loadWeightLb
      )
      if (evaluated.combinedRisk === 'NO_TRAVEL') {
        noTravelCheckpoints += 1
      } else if (evaluated.combinedRisk === 'SEVERE') {
        severeMiles += cp.segment_miles
      } else if (evaluated.combinedRisk === 'HIGH') {
        highMiles += cp.segment_miles
      }
      if (evaluated.riskScore !== null) {
        weightedSum += evaluated.riskScore * cp.segment_miles
        knownMiles += cp.segment_miles
      }
    })

    return {
      id: route.id,
      name: route.name,
      severeMiles: Number(severeMiles.toFixed(1)),
      highMiles: Number(highMiles.toFixed(1)),
      noTravelCheckpoints,
      averageRiskScore: knownMiles > 0 ? Number((weightedSum / knownMiles).toFixed(2)) : null,
      durationMinutes: route.duration_minutes,
      isSafe: noTravelCheckpoints === 0,
      isRecommended: false,
    }
  })

  const safe = summaries.filter((s) => s.isSafe)
  if (safe.length === 0) {
    return { summaries, recommendedRouteId: null, noSafeRoute: true }
  }

  safe.sort((a, b) => {
    if (a.severeMiles !== b.severeMiles) return a.severeMiles - b.severeMiles
    if (a.highMiles !== b.highMiles) return a.highMiles - b.highMiles
    const avgA = a.averageRiskScore ?? Number.POSITIVE_INFINITY
    const avgB = b.averageRiskScore ?? Number.POSITIVE_INFINITY
    if (avgA !== avgB) return avgA - avgB
    return a.durationMinutes - b.durationMinutes
  })

  const bestId = safe[0].id
  return {
    summaries: summaries.map((s) => ({ ...s, isRecommended: s.id === bestId })),
    recommendedRouteId: bestId,
    noSafeRoute: false,
  }
}
