import type { LocationPoint, RouteAnalysisResponse, RouteAnalyzePayload } from '@/types/routing'

const REQUEST_TIMEOUT_MS = 28000

export function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '')
  if (configured) {
    return configured
  }
  if (import.meta.env.DEV) {
    return 'http://127.0.0.1:8000/api'
  }
  throw new Error('VITE_API_BASE_URL is not configured for production.')
}

async function fetchWithColdStartRetry(
  url: string,
  init: RequestInit,
  retries = 1
): Promise<Response> {
  let lastError: unknown = null

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

    try {
      const response = await fetch(url, { ...init, signal: controller.signal })
      window.clearTimeout(timer)
      if (response.status >= 502 && response.status <= 504 && attempt < retries) {
        await new Promise((resolve) => window.setTimeout(resolve, 1200))
        continue
      }
      return response
    } catch (err) {
      window.clearTimeout(timer)
      lastError = err
      if (attempt < retries) {
        await new Promise((resolve) => window.setTimeout(resolve, 1200))
        continue
      }
    }
  }

  if (lastError instanceof DOMException && lastError.name === 'AbortError') {
    throw new Error('The routing request timed out. Please try again.')
  }
  throw new Error('Unable to reach the RouteGuard backend service. Please retry.')
}

export async function searchLocations(query: string): Promise<LocationPoint[]> {
  if (query.trim().length < 2) {
    return []
  }
  const baseUrl = resolveApiBaseUrl()
  const response = await fetchWithColdStartRetry(
    `${baseUrl}/geocode/?q=${encodeURIComponent(query.trim())}`,
    { method: 'GET' },
    1
  )
  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err.error || 'Failed to search US locations.')
  }
  const data = await response.json()
  return data.results ?? []
}

export async function analyzeRoutes(payload: RouteAnalyzePayload): Promise<RouteAnalysisResponse> {
  const baseUrl = resolveApiBaseUrl()
  const response = await fetchWithColdStartRetry(
    `${baseUrl}/routes/analyze/`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
    1
  )
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || 'Route analysis failed.')
  }
  return data as RouteAnalysisResponse
}
