import { useEffect, useMemo, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import * as maplibregl from 'maplibre-gl'
import { Maximize2, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { evaluateCheckpointForLoad } from '@/lib/riskCalculator'
import { formatEta, riskHexColor, riskLabel } from '@/lib/utils'
import type { CheckpointData, RouteAnalysisResponse } from '@/types/routing'

interface RouteMapProps {
  analysis: RouteAnalysisResponse
  selectedRouteId: string
  selectedCheckpointIndex: number | null
  forecastOffsetHours: number
  showHeatmap: boolean
  heatmapMetric: 'combined' | 'wind' | 'precipitation'
  onSelectRoute: (routeId: string) => void
  onSelectCheckpoint: (index: number) => void
}

const ROUTE_COLORS: Record<string, string> = {
  'route-1': '#0F766E',
  'route-2': '#2563EB',
  'route-3': '#7C3AED',
}

const FALLBACK_RASTER_STYLE: mapboxgl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-base',
      type: 'raster',
      source: 'osm',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
}

export function RouteMap({
  analysis,
  selectedRouteId,
  selectedCheckpointIndex,
  forecastOffsetHours,
  showHeatmap,
  heatmapMetric,
  onSelectRoute,
  onSelectCheckpoint,
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const popupRef = useRef<mapboxgl.Popup | null>(null)
  const markersRef = useRef<mapboxgl.Marker[]>([])
  const [mapReady, setMapReady] = useState(false)
  const [mapError, setMapError] = useState<string | null>(null)

  const selectedRoute = useMemo(
    () => analysis.routes.find((r) => r.id === selectedRouteId) ?? analysis.routes[0],
    [analysis.routes, selectedRouteId]
  )

  const heatmapGeoJson = useMemo(() => {
    const features = analysis.corridor_forecast_grid.map((cell) => {
      const hour = cell.hours[forecastOffsetHours] ?? cell.hours[0]
      let intensity = 0.05
      if (hour) {
        if (heatmapMetric === 'wind') {
          intensity = Math.min(1, (hour.wind_mph ?? 0) / 60)
        } else if (heatmapMetric === 'precipitation') {
          const precip = (hour.rain_in_hr ?? 0) + (hour.snow_in_hr ?? 0) * 0.35
          intensity = Math.min(1, precip / 1.0)
        } else {
          const evaluated = evaluateCheckpointForLoad(
            hour.wind_mph,
            hour.rain_in_hr,
            hour.snow_in_hr,
            analysis.load_weight_lb
          )
          intensity = evaluated.riskScore ? evaluated.riskScore / 5 : 0.2
        }
      }
      return {
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: [cell.lon, cell.lat],
        },
        properties: {
          intensity,
        },
      }
    })
    return {
      type: 'FeatureCollection' as const,
      features,
    }
  }, [analysis.corridor_forecast_grid, analysis.load_weight_lb, forecastOffsetHours, heatmapMetric])

  const checkpointsGeoJson = useMemo(() => {
    const features = (selectedRoute?.checkpoints ?? []).map((cp: CheckpointData) => ({
      type: 'Feature' as const,
      geometry: {
        type: 'Point' as const,
        coordinates: [cp.lon, cp.lat],
      },
      properties: {
        index: cp.index,
        mile_marker: cp.mile_marker,
        combined_risk: cp.combined_risk,
        color: riskHexColor(cp.combined_risk),
        is_selected: cp.index === selectedCheckpointIndex ? 1 : 0,
      },
    }))
    return {
      type: 'FeatureCollection' as const,
      features,
    }
  }, [selectedRoute, selectedCheckpointIndex])

  const fitAllRoutes = () => {
    const map = mapRef.current
    if (!map) return
    const BoundsClass = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || '').trim()
      ? mapboxgl.LngLatBounds
      : (maplibregl.LngLatBounds as unknown as typeof mapboxgl.LngLatBounds)
    const bounds = new BoundsClass()
    analysis.routes.forEach((route) => {
      route.geometry.coordinates.forEach((coord) => {
        bounds.extend(coord as [number, number])
      })
    })
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, { padding: 56, duration: 500 })
    }
  }

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const token = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || '').trim()
    let map: mapboxgl.Map
    try {
      if (token) {
        mapboxgl.accessToken = token
        map = new mapboxgl.Map({
          container: containerRef.current,
          style: 'mapbox://styles/mapbox/light-v11',
          center: [analysis.origin.lon, analysis.origin.lat],
          zoom: 5,
          preserveDrawingBuffer: true,
        })
      } else {
        map = new maplibregl.Map({
          container: containerRef.current,
          style: FALLBACK_RASTER_STYLE as unknown as maplibregl.StyleSpecification,
          center: [analysis.origin.lon, analysis.origin.lat],
          zoom: 5,
        }) as unknown as mapboxgl.Map
      }
    } catch {
      setMapError('Interactive map requires WebGL support in this browser.')
      return
    }

    mapRef.current = map
    map.on('load', () => {
      setMapReady(true)
    })
    map.on('error', () => {
      setMapError(null)
    })

    return () => {
      markersRef.current.forEach((m) => m.remove())
      markersRef.current = []
      popupRef.current?.remove()
      map.remove()
      mapRef.current = null
      setMapReady(false)
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    if (!map.getSource('corridor-heatmap-src')) {
      map.addSource('corridor-heatmap-src', {
        type: 'geojson',
        data: heatmapGeoJson,
      })
      map.addLayer({
        id: 'corridor-heatmap-layer',
        type: 'heatmap',
        source: 'corridor-heatmap-src',
        paint: {
          'heatmap-weight': ['get', 'intensity'],
          'heatmap-intensity': 1.2,
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 3, 28, 8, 52],
          'heatmap-opacity': showHeatmap ? 0.62 : 0,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(15, 118, 110, 0)',
            0.25,
            'rgba(22, 163, 74, 0.55)',
            0.5,
            'rgba(217, 119, 6, 0.72)',
            0.75,
            'rgba(220, 38, 38, 0.85)',
            1,
            'rgba(127, 29, 29, 0.95)',
          ],
        },
      })
    } else {
      const src = map.getSource('corridor-heatmap-src') as mapboxgl.GeoJSONSource
      src.setData(heatmapGeoJson)
      map.setPaintProperty('corridor-heatmap-layer', 'heatmap-opacity', showHeatmap ? 0.62 : 0)
    }

    analysis.routes.forEach((route) => {
      const sourceId = `route-src-${route.id}`
      const layerId = `route-layer-${route.id}`
      const isSelected = route.id === selectedRouteId
      const routeGeoJson = {
        type: 'Feature' as const,
        geometry: route.geometry,
        properties: { id: route.id },
      }

      if (!map.getSource(sourceId)) {
        map.addSource(sourceId, { type: 'geojson', data: routeGeoJson })
        map.addLayer({
          id: layerId,
          type: 'line',
          source: sourceId,
          layout: {
            'line-join': 'round',
            'line-cap': 'round',
          },
          paint: {
            'line-color': ROUTE_COLORS[route.id] || '#0F766E',
            'line-width': isSelected ? 6 : 3.5,
            'line-opacity': isSelected ? 0.95 : 0.45,
          },
        })
        map.on('click', layerId, () => {
          onSelectRoute(route.id)
        })
        map.on('mouseenter', layerId, () => {
          map.getCanvas().style.cursor = 'pointer'
        })
        map.on('mouseleave', layerId, () => {
          map.getCanvas().style.cursor = ''
        })
      } else {
        const src = map.getSource(sourceId) as mapboxgl.GeoJSONSource
        src.setData(routeGeoJson)
        map.setPaintProperty(layerId, 'line-width', isSelected ? 6 : 3.5)
        map.setPaintProperty(layerId, 'line-opacity', isSelected ? 0.95 : 0.45)
      }
    })

    if (!map.getSource('checkpoints-src')) {
      map.addSource('checkpoints-src', {
        type: 'geojson',
        data: checkpointsGeoJson,
      })
      map.addLayer({
        id: 'checkpoints-layer',
        type: 'circle',
        source: 'checkpoints-src',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'is_selected'], 1], 8.5, 5.5],
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': ['case', ['==', ['get', 'is_selected'], 1], 2.5, 1.5],
        },
      })
      map.on('click', 'checkpoints-layer', (e) => {
        const feature = e.features?.[0] as { properties?: Record<string, unknown> } | undefined
        if (!feature || !feature.properties) return
        const idx = Number(feature.properties.index)
        onSelectCheckpoint(idx)
      })
      map.on('mouseenter', 'checkpoints-layer', () => {
        map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', 'checkpoints-layer', () => {
        map.getCanvas().style.cursor = ''
      })
    } else {
      const cpSrc = map.getSource('checkpoints-src') as mapboxgl.GeoJSONSource
      cpSrc.setData(checkpointsGeoJson)
    }

    markersRef.current.forEach((m) => m.remove())
    markersRef.current = []

    const createPinEl = (label: string, bg: string) => {
      const el = document.createElement('div')
      el.className = 'flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold text-white shadow-md border-2 border-white'
      el.style.backgroundColor = bg
      el.textContent = label
      return el
    }

    const MarkerClass = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || '').trim()
      ? mapboxgl.Marker
      : (maplibregl.Marker as unknown as typeof mapboxgl.Marker)

    const originMarker = new MarkerClass({
      element: createPinEl('ORIGIN', '#0B1F3A'),
    })
      .setLngLat([analysis.origin.lon, analysis.origin.lat])
      .addTo(map)

    const destMarker = new MarkerClass({
      element: createPinEl('DEST', '#0F766E'),
    })
      .setLngLat([analysis.destination.lon, analysis.destination.lat])
      .addTo(map)

    markersRef.current = [originMarker, destMarker]
  }, [mapReady, analysis, selectedRouteId, heatmapGeoJson, checkpointsGeoJson, showHeatmap])

  useEffect(() => {
    if (mapReady) {
      fitAllRoutes()
    }
  }, [mapReady, analysis.origin.lat, analysis.origin.lon, analysis.destination.lat, analysis.destination.lon])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || selectedCheckpointIndex === null || !selectedRoute) return
    const cp = selectedRoute.checkpoints.find((c) => c.index === selectedCheckpointIndex)
    if (!cp) return

    popupRef.current?.remove()
    const html = `
      <div style="font-family: Inter, sans-serif; font-size: 12px; color: #0B1F3A; min-width: 185px;">
        <div style="font-weight: 700; margin-bottom: 4px;">
          Mile ${cp.mile_marker.toFixed(1)} • ${riskLabel(cp.combined_risk)}
        </div>
        <div style="color: #475569; margin-bottom: 4px;">ETA: ${formatEta(cp.eta_iso)}</div>
        <div>Wind: <strong>${cp.wind_mph !== null ? `${cp.wind_mph.toFixed(1)} mph` : 'N/A'}</strong></div>
        <div>Rain: <strong>${cp.rain_in_hr !== null ? `${cp.rain_in_hr.toFixed(2)} in/hr` : 'N/A'}</strong></div>
        <div>Snow: <strong>${cp.snow_in_hr !== null ? `${cp.snow_in_hr.toFixed(2)} in/hr` : 'N/A'}</strong></div>
      </div>
    `
    const PopupClass = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || '').trim()
      ? mapboxgl.Popup
      : (maplibregl.Popup as unknown as typeof mapboxgl.Popup)

    popupRef.current = new PopupClass({ offset: 12, closeButton: true })
      .setLngLat([cp.lon, cp.lat])
      .setHTML(html)
      .addTo(map)
  }, [mapReady, selectedCheckpointIndex, selectedRoute])

  return (
    <div className="relative h-[460px] w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#E2E8F0] lg:h-[540px]">
      {mapError ? (
        <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[#475569]">
          {mapError}
        </div>
      ) : (
        <div ref={containerRef} className="h-full w-full" data-testid="route-map-canvas" />
      )}

      <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Zoom in"
          onClick={() => mapRef.current?.zoomIn()}
          className="h-8 w-8 bg-white/95 shadow-sm"
        >
          <Plus className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Zoom out"
          onClick={() => mapRef.current?.zoomOut()}
          className="h-8 w-8 bg-white/95 shadow-sm"
        >
          <Minus className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Fit to routes"
          onClick={fitAllRoutes}
          className="h-8 w-8 bg-white/95 shadow-sm"
        >
          <Maximize2 className="h-4 w-4" />
        </Button>
      </div>

      <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-[#E2E8F0] bg-white/95 px-3 py-2 text-[11px] shadow-sm">
        <div className="flex items-center gap-2 border-r border-[#E2E8F0] pr-3">
          {analysis.routes.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRoute(r.id)}
              className={`flex items-center gap-1.5 font-semibold cursor-pointer ${
                r.id === selectedRouteId ? 'text-[#0B1F3A] underline' : 'text-[#64748B]'
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: ROUTE_COLORS[r.id] || '#0F766E' }}
              />
              <span>{r.name}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['LOW', 'MODERATE', 'HIGH', 'SEVERE', 'NO_TRAVEL', 'UNKNOWN'] as const).map((lvl) => (
            <span key={lvl} className="flex items-center gap-1 text-[#334155]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: riskHexColor(lvl) }}
              />
              <span>{riskLabel(lvl)}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
