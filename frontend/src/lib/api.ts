import type { LocationPoint, RouteAnalysisResponse, RouteAnalyzePayload } from '@/types/routing'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '')

export async function searchLocations(query: string): Promise<LocationPoint[]> {
  if (query.trim().length < 2) {
    return []
  }
  const response = await fetch(`${API_BASE_URL}/geocode/?q=${encodeURIComponent(query.trim())}`)
  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err.error || 'Failed to search US locations.')
  }
  const data = await response.json()
  return data.results ?? []
}

export async function analyzeRoutes(payload: RouteAnalyzePayload): Promise<RouteAnalysisResponse> {
  const response = await fetch(`${API_BASE_URL}/routes/analyze/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || 'Route analysis failed.')
  }
  return data as RouteAnalysisResponse
}
