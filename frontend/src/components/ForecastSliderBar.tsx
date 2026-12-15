import { Clock, Flame, Layers } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { formatEta } from '@/lib/utils'

interface ForecastSliderBarProps {
  departureIso: string
  forecastOffsetHours: number
  onOffsetChange: (hours: number) => void
  showHeatmap: boolean
  onToggleHeatmap: () => void
  heatmapMetric: 'combined' | 'wind' | 'precipitation'
  onMetricChange: (metric: 'combined' | 'wind' | 'precipitation') => void
}

export function ForecastSliderBar({
  departureIso,
  forecastOffsetHours,
  onOffsetChange,
  showHeatmap,
  onToggleHeatmap,
  heatmapMetric,
  onMetricChange,
}: ForecastSliderBarProps) {
  const baseTime = new Date(departureIso).getTime()
  const activeIso = Number.isNaN(baseTime)
    ? departureIso
    : new Date(baseTime + forecastOffsetHours * 3600 * 1000).toISOString()

  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
              <Clock className="h-4 w-4 text-[#0F766E]" />
              <span>0–48 Hour Corridor Forecast Slider</span>
              <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono-tabular text-[#0F766E]">
                +{forecastOffsetHours}h
              </span>
            </div>
            <span className="font-mono-tabular text-xs text-[#475569]">
              {formatEta(activeIso)}
            </span>
          </div>

          <Slider
            aria-label="Forecast hour offset"
            min={0}
            max={48}
            step={1}
            value={[forecastOffsetHours]}
            onValueChange={(vals) => onOffsetChange(vals[0] ?? 0)}
          />

          <div className="flex justify-between font-mono-tabular text-[10px] text-[#64748B]">
            <span>0h (Departure)</span>
            <span>+12h</span>
            <span>+24h</span>
            <span>+36h</span>
            <span>+48h</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[#F1F5F9] pt-2 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
          <Button
            type="button"
            size="sm"
            variant={showHeatmap ? 'default' : 'outline'}
            onClick={onToggleHeatmap}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>{showHeatmap ? 'Heatmap On' : 'Heatmap Off'}</span>
          </Button>

          <div className="flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-1">
            <Layers className="ml-1.5 h-3.5 w-3.5 text-[#64748B]" />
            {(['combined', 'wind', 'precipitation'] as const).map((metric) => (
              <button
                key={metric}
                type="button"
                onClick={() => onMetricChange(metric)}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
                  heatmapMetric === metric
                    ? 'bg-[#0B1F3A] text-white'
                    : 'text-[#475569] hover:bg-white'
                }`}
              >
                {metric}
              </button>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
