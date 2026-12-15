import { useMemo, useState } from 'react'
import { Scale } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { simulateRoutesForLoad } from '@/lib/riskCalculator'
import { formatDuration } from '@/lib/utils'
import type { RouteAnalysisResponse } from '@/types/routing'

interface LoadWhatIfSimulatorProps {
  analysis: RouteAnalysisResponse
}

export function LoadWhatIfSimulator({ analysis }: LoadWhatIfSimulatorProps) {
  const [simulatedWeight, setSimulatedWeight] = useState<number>(analysis.load_weight_lb)

  const simulation = useMemo(
    () => simulateRoutesForLoad(analysis.routes, simulatedWeight),
    [analysis.routes, simulatedWeight]
  )

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-[#0F766E]" />
          <CardTitle>Load Weight What-If Simulator</CardTitle>
        </div>
        <span className="font-mono-tabular text-xs font-bold text-[#0F766E]">
          {simulatedWeight.toLocaleString()} lb
        </span>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between text-xs text-[#475569]">
            <span>Adjust cargo weight to test wind-load escalation rules</span>
            <span>Actual: {analysis.load_weight_lb.toLocaleString()} lb</span>
          </div>
          <Slider
            aria-label="Simulated load weight"
            min={5000}
            max={80000}
            step={1000}
            value={[simulatedWeight]}
            onValueChange={(vals) => setSimulatedWeight(vals[0] ?? analysis.load_weight_lb)}
          />
          <div className="flex justify-between font-mono-tabular text-[10px] text-[#64748B]">
            <span>5,000 lb</span>
            <span>30,000 lb (45–54 mph → NO TRAVEL)</span>
            <span>40,000 lb (35–44 mph → SEVERE)</span>
            <span>80,000 lb</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {simulation.summaries.map((item) => (
            <div
              key={item.id}
              className={`rounded-lg border p-3 text-xs ${
                item.isRecommended
                  ? 'border-[#0F766E] bg-[#F0FDFA]'
                  : !item.isSafe
                    ? 'border-[#FCA5A5] bg-[#FEF2F2]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center justify-between font-bold text-[#0B1F3A]">
                <span>{item.name}</span>
                {item.isRecommended && (
                  <Badge className="border-[#5EEAD4] bg-[#CCFBF1] text-[#0F766E]">
                    Recommended
                  </Badge>
                )}
                {!item.isSafe && (
                  <Badge className="border-[#450A0A] bg-[#7F1D1D] text-white">
                    NO TRAVEL
                  </Badge>
                )}
              </div>
              <div className="mt-2 space-y-1 font-mono-tabular text-[#334155]">
                <div>SEVERE: {item.severeMiles.toFixed(1)} mi</div>
                <div>HIGH: {item.highMiles.toFixed(1)} mi</div>
                <div>
                  Avg Risk: {item.averageRiskScore !== null ? item.averageRiskScore.toFixed(2) : 'N/A'} •{' '}
                  {formatDuration(item.durationMinutes)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
