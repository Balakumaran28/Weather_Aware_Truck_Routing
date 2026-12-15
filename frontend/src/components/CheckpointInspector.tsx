import { CloudRain, CloudSnow, MapPin, ShieldAlert, Wind } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatEta, riskBadgeClasses, riskLabel } from '@/lib/utils'
import type { CheckpointData, RouteAlternative } from '@/types/routing'

interface CheckpointInspectorProps {
  route: RouteAlternative
  selectedCheckpointIndex: number | null
  onSelectCheckpoint: (index: number) => void
}

export function CheckpointInspector({
  route,
  selectedCheckpointIndex,
  onSelectCheckpoint,
}: CheckpointInspectorProps) {
  const activeCheckpoint: CheckpointData | undefined =
    route.checkpoints.find((c) => c.index === selectedCheckpointIndex) ?? route.checkpoints[0]

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-[#0F766E]" />
          <CardTitle>Checkpoint Inspector ({route.name})</CardTitle>
        </div>
        <span className="font-mono-tabular text-xs text-[#64748B]">
          {route.checkpoints.length} checkpoints
        </span>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {activeCheckpoint && (
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-[#0B1F3A]">
                  Mile {activeCheckpoint.mile_marker.toFixed(1)}
                </div>
                <div className="font-mono-tabular text-xs text-[#475569]">
                  ETA: {formatEta(activeCheckpoint.eta_iso)} (+{activeCheckpoint.hours_from_departure}h)
                </div>
              </div>
              <Badge className={riskBadgeClasses(activeCheckpoint.combined_risk)}>
                {riskLabel(activeCheckpoint.combined_risk)}
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-md border border-[#E2E8F0] bg-white p-2">
                <div className="flex items-center gap-1 text-[#64748B]">
                  <Wind className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>Wind</span>
                </div>
                <div className="mt-1 font-mono-tabular font-semibold text-[#0B1F3A]">
                  {activeCheckpoint.wind_mph !== null
                    ? `${activeCheckpoint.wind_mph.toFixed(1)} mph`
                    : 'N/A'}
                </div>
                <div className="mt-0.5 text-[10px] font-semibold text-[#475569]">
                  {riskLabel(activeCheckpoint.wind_risk)}
                </div>
              </div>

              <div className="rounded-md border border-[#E2E8F0] bg-white p-2">
                <div className="flex items-center gap-1 text-[#64748B]">
                  <CloudRain className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span>Rain</span>
                </div>
                <div className="mt-1 font-mono-tabular font-semibold text-[#0B1F3A]">
                  {activeCheckpoint.rain_in_hr !== null
                    ? `${activeCheckpoint.rain_in_hr.toFixed(2)} in/hr`
                    : 'N/A'}
                </div>
                <div className="mt-0.5 text-[10px] font-semibold text-[#475569]">
                  {riskLabel(activeCheckpoint.rain_risk)}
                </div>
              </div>

              <div className="rounded-md border border-[#E2E8F0] bg-white p-2">
                <div className="flex items-center gap-1 text-[#64748B]">
                  <CloudSnow className="h-3.5 w-3.5 text-[#7C3AED]" />
                  <span>Snow</span>
                </div>
                <div className="mt-1 font-mono-tabular font-semibold text-[#0B1F3A]">
                  {activeCheckpoint.snow_in_hr !== null
                    ? `${activeCheckpoint.snow_in_hr.toFixed(2)} in/hr`
                    : 'N/A'}
                </div>
                <div className="mt-0.5 text-[10px] font-semibold text-[#475569]">
                  {riskLabel(activeCheckpoint.snow_risk)}
                </div>
              </div>
            </div>

            {activeCheckpoint.load_escalated && (
              <div className="flex items-center gap-1.5 rounded-md bg-[#FEF3C7] px-2.5 py-1.5 text-xs font-medium text-[#92400E]">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                <span>Load weight rule escalated this checkpoint&apos;s wind risk.</span>
              </div>
            )}

            {activeCheckpoint.reasons.length > 0 && (
              <ul className="space-y-1 text-xs text-[#334155]">
                {activeCheckpoint.reasons.map((reason, idx) => (
                  <li key={idx}>• {reason}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="max-h-[290px] overflow-y-auto rounded-lg border border-[#E2E8F0]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-3 py-2 font-semibold">Mile</th>
                <th className="px-3 py-2 font-semibold">Wind</th>
                <th className="px-3 py-2 font-semibold">Precip</th>
                <th className="px-3 py-2 font-semibold">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {route.checkpoints.map((cp) => {
                const isSelected = activeCheckpoint?.index === cp.index
                const precip = (cp.rain_in_hr ?? 0) + (cp.snow_in_hr ?? 0)
                return (
                  <tr
                    key={cp.index}
                    onClick={() => onSelectCheckpoint(cp.index)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#F0FDFA]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <td className="px-3 py-2 font-mono-tabular font-medium">
                      {cp.mile_marker.toFixed(0)}
                    </td>
                    <td className="px-3 py-2 font-mono-tabular">
                      {cp.wind_mph !== null ? `${cp.wind_mph.toFixed(0)} mph` : 'N/A'}
                    </td>
                    <td className="px-3 py-2 font-mono-tabular">
                      {cp.rain_in_hr !== null || cp.snow_in_hr !== null
                        ? `${precip.toFixed(2)} in`
                        : 'N/A'}
                    </td>
                    <td className="px-3 py-2">
                      <Badge className={`text-[10px] ${riskBadgeClasses(cp.combined_risk)}`}>
                        {riskLabel(cp.combined_risk)}
                      </Badge>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
