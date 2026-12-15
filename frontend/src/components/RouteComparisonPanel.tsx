import { AlertTriangle, CheckCircle2, Clock, Route, ShieldAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { formatDuration } from '@/lib/utils'
import type { RouteAnalysisResponse, RouteAlternative } from '@/types/routing'

interface RouteComparisonPanelProps {
  analysis: RouteAnalysisResponse
  selectedRouteId: string
  onSelectRoute: (routeId: string) => void
}

const ROUTE_COLORS: Record<string, string> = {
  'route-1': '#0F766E',
  'route-2': '#2563EB',
  'route-3': '#7C3AED',
}

export function RouteComparisonPanel({
  analysis,
  selectedRouteId,
  onSelectRoute,
}: RouteComparisonPanelProps) {
  return (
    <div className="space-y-3">
      <div
        className={`rounded-xl border px-4 py-3 ${
          analysis.no_safe_route
            ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#7F1D1D]'
            : 'border-[#99F6E4] bg-[#F0FDFA] text-[#0B1F3A]'
        }`}
      >
        <div className="flex items-start gap-3">
          {analysis.no_safe_route ? (
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#991B1B]" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
          )}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider">
                {analysis.no_safe_route ? 'No Safe Route Available' : 'Recommended Route'}
              </span>
              <span className="text-xs text-[#475569]">
                Ranking: 1. Severe mi → 2. High mi → 3. Avg risk → 4. Travel time
              </span>
            </div>
            <p className="text-sm font-medium">{analysis.recommendation_explanation}</p>
            {analysis.metadata.route_availability_note && (
              <p className="text-xs font-medium text-[#B45309]">
                {analysis.metadata.route_availability_note}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {analysis.routes.map((route: RouteAlternative) => {
          const isSelected = route.id === selectedRouteId
          const color = ROUTE_COLORS[route.id] || '#0F766E'
          const hasNoTravel = route.no_travel_checkpoints > 0

          return (
            <Card
              key={route.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectRoute(route.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectRoute(route.id)
                }
              }}
              className={`cursor-pointer transition-all ${
                isSelected
                  ? 'border-2 border-[#0F766E] ring-2 ring-[#0F766E]/15'
                  : 'hover:border-[#94A3B8]'
              }`}
            >
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <span className="text-sm font-bold text-[#0B1F3A]">{route.name}</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {route.is_recommended && (
                      <Badge className="border-[#5EEAD4] bg-[#CCFBF1] text-[#0F766E]">
                        Recommended
                      </Badge>
                    )}
                    {hasNoTravel && (
                      <Badge className="border-[#450A0A] bg-[#7F1D1D] text-white">
                        NO TRAVEL
                      </Badge>
                    )}
                    {!route.is_verified_safe && !hasNoTravel && (
                      <Badge className="border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]">
                        Incomplete Data
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 border-y border-[#F1F5F9] py-2 text-xs">
                  <div>
                    <span className="block text-[#64748B]">Distance</span>
                    <span className="font-mono-tabular font-semibold text-[#0B1F3A]">
                      {route.distance_miles.toFixed(1)} mi
                    </span>
                  </div>
                  <div>
                    <span className="flex items-center gap-1 text-[#64748B]">
                      <Clock className="h-3 w-3" />
                      Time
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#0B1F3A]">
                      {formatDuration(route.duration_minutes)}
                    </span>
                  </div>
                  <div>
                    <span className="flex items-center gap-1 text-[#64748B]">
                      <Route className="h-3 w-3" />
                      Avg Risk
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#0B1F3A]">
                      {route.average_risk_score !== null
                        ? `${route.average_risk_score.toFixed(2)}/5`
                        : 'N/A'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#DC2626] font-medium">SEVERE</span>
                    <span className="font-mono-tabular font-semibold">
                      {route.severe_miles.toFixed(1)} mi
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#EA580C] font-medium">HIGH</span>
                    <span className="font-mono-tabular font-semibold">
                      {route.high_miles.toFixed(1)} mi
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#D97706] font-medium">MODERATE</span>
                    <span className="font-mono-tabular font-semibold">
                      {route.moderate_miles.toFixed(1)} mi
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#16A34A] font-medium">LOW</span>
                    <span className="font-mono-tabular font-semibold">
                      {route.low_miles.toFixed(1)} mi
                    </span>
                  </div>
                </div>

                {route.has_incomplete_weather && (
                  <div className="flex items-center gap-1.5 text-[11px] text-[#B45309]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {route.weather_completeness_pct}% weather coverage ({route.unknown_checkpoints} unknown)
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
