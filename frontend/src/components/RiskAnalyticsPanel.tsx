import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { BarChart3 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { RouteAnalysisResponse, RouteAlternative } from '@/types/routing'

interface RiskAnalyticsPanelProps {
  analysis: RouteAnalysisResponse
  selectedRoute: RouteAlternative
}

export function RiskAnalyticsPanel({ analysis, selectedRoute }: RiskAnalyticsPanelProps) {
  const comparisonData = analysis.routes.map((r) => ({
    name: r.name,
    LOW: r.low_miles,
    MODERATE: r.moderate_miles,
    HIGH: r.high_miles,
    SEVERE: r.severe_miles,
    NO_TRAVEL: r.no_travel_miles,
  }))

  const timelineData = selectedRoute.checkpoints.map((cp) => ({
    mile: Math.round(cp.mile_marker),
    riskScore: cp.risk_score ?? 0,
    windMph: cp.wind_mph ?? 0,
  }))

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#0F766E]" />
          <CardTitle>Risk Exposure by Route (Miles)</CardTitle>
        </CardHeader>
        <CardContent className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis tick={{ fontSize: 11, fill: '#334155' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="LOW" stackId="a" fill="#16A34A" />
              <Bar dataKey="MODERATE" stackId="a" fill="#D97706" />
              <Bar dataKey="HIGH" stackId="a" fill="#EA580C" />
              <Bar dataKey="SEVERE" stackId="a" fill="#DC2626" />
              <Bar dataKey="NO_TRAVEL" stackId="a" fill="#7F1D1D" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Route Safety Timeline ({selectedRoute.name})</CardTitle>
          <span className="text-xs text-[#64748B]">Risk Score (1–5) &amp; Wind (mph)</span>
        </CardHeader>
        <CardContent className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={timelineData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis
                dataKey="mile"
                tick={{ fontSize: 11, fill: '#334155' }}
                tickFormatter={(v) => `${v}mi`}
              />
              <YAxis yAxisId="left" domain={[0, 5]} tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ fontSize: 11, fill: '#334155' }}
              />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="riskScore"
                name="Risk Score"
                stroke="#0F766E"
                fill="#99F6E4"
                fillOpacity={0.5}
              />
              <Area
                yAxisId="right"
                type="monotone"
                dataKey="windMph"
                name="Wind (mph)"
                stroke="#2563EB"
                fill="#BFDBFE"
                fillOpacity={0.3}
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  )
}
