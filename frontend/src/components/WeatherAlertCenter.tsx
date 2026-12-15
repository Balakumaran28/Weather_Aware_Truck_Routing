import { useState } from 'react'
import { AlertOctagon, CheckCircle2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatEta, riskBadgeClasses, riskLabel } from '@/lib/utils'
import type { RiskLevel, WeatherAlertItem } from '@/types/routing'

interface WeatherAlertCenterProps {
  alerts: WeatherAlertItem[]
  onJumpToAlert: (routeId: string, checkpointIndex: number) => void
}

export function WeatherAlertCenter({ alerts, onJumpToAlert }: WeatherAlertCenterProps) {
  const [filter, setFilter] = useState<'ALL' | RiskLevel>('ALL')

  const filtered =
    filter === 'ALL' ? alerts : alerts.filter((alert) => alert.risk === filter)

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <AlertOctagon className="h-4 w-4 text-[#DC2626]" />
          <CardTitle>Weather Alert Center ({alerts.length})</CardTitle>
        </div>
        <div className="flex flex-wrap gap-1">
          {(['ALL', 'NO_TRAVEL', 'SEVERE', 'HIGH', 'UNKNOWN'] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setFilter(level)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                filter === level
                  ? 'bg-[#0B1F3A] text-white'
                  : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
              }`}
            >
              {level === 'ALL' ? 'All' : riskLabel(level)}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {filtered.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-sm text-[#166534]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>No high-severity weather alerts match the current filter.</span>
          </div>
        ) : (
          <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
            {filtered.map((alert, idx) => (
              <button
                key={`${alert.route_id}-${alert.checkpoint_index}-${idx}`}
                type="button"
                onClick={() => onJumpToAlert(alert.route_id, alert.checkpoint_index)}
                className="flex w-full items-start justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white p-3 text-left transition-colors hover:border-[#0F766E] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
                    <span>{alert.route_name}</span>
                    <span>•</span>
                    <span className="font-mono-tabular">Mile {alert.mile_marker.toFixed(1)}</span>
                    <span className="font-mono-tabular text-[#64748B]">
                      {formatEta(alert.eta_iso)}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569]">{alert.message}</p>
                </div>
                <Badge className={`shrink-0 ${riskBadgeClasses(alert.risk)}`}>
                  {riskLabel(alert.risk)}
                </Badge>
              </button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
