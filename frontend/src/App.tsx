import { useMemo, useState } from 'react'
import { AlertCircle, Compass, ShieldCheck, Truck } from 'lucide-react'
import { CheckpointInspector } from '@/components/CheckpointInspector'
import { ForecastSliderBar } from '@/components/ForecastSliderBar'
import { HeaderBar } from '@/components/HeaderBar'
import { LoadWhatIfSimulator } from '@/components/LoadWhatIfSimulator'
import { RiskAnalyticsPanel } from '@/components/RiskAnalyticsPanel'
import { RouteComparisonPanel } from '@/components/RouteComparisonPanel'
import { RouteMap } from '@/components/RouteMap'
import { RoutePlannerForm } from '@/components/RoutePlannerForm'
import { WeatherAlertCenter } from '@/components/WeatherAlertCenter'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { analyzeRoutes } from '@/lib/api'
import { exportRouteSafetyPdf } from '@/lib/pdfReport'
import type { RouteAnalysisResponse, RouteAnalyzePayload } from '@/types/routing'

export function App() {
  const [analysis, setAnalysis] = useState<RouteAnalysisResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedRouteId, setSelectedRouteId] = useState<string>('route-1')
  const [selectedCheckpointIndex, setSelectedCheckpointIndex] = useState<number | null>(0)
  const [forecastOffsetHours, setForecastOffsetHours] = useState<number>(0)
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true)
  const [heatmapMetric, setHeatmapMetric] = useState<'combined' | 'wind' | 'precipitation'>(
    'combined'
  )

  const handleAnalyze = async (payload: RouteAnalyzePayload) => {
    setLoading(true)
    setError(null)
    try {
      const result = await analyzeRoutes(payload)
      setAnalysis(result)
      const initialRouteId =
        result.recommended_route_id ?? result.routes[0]?.id ?? 'route-1'
      setSelectedRouteId(initialRouteId)
      setSelectedCheckpointIndex(0)
      setForecastOffsetHours(0)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze routes.')
    } finally {
      setLoading(false)
    }
  }

  const selectedRoute = useMemo(() => {
    if (!analysis) return null
    return analysis.routes.find((r) => r.id === selectedRouteId) ?? analysis.routes[0] ?? null
  }, [analysis, selectedRouteId])

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#0B1F3A]">
      <HeaderBar
        analysis={analysis}
        onExportPdf={() => {
          if (analysis) exportRouteSafetyPdf(analysis)
        }}
      />

      <main className="mx-auto max-w-[1600px] space-y-5 px-4 py-5 sm:px-6">
        <RoutePlannerForm loading={loading} onAnalyze={handleAnalyze} />

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#B91C1C]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!analysis && !loading && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card>
              <CardContent className="space-y-2 p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#CCFBF1] text-[#0F766E]">
                  <Compass className="h-5 w-5" />
                </div>
                <h2 className="text-sm font-bold text-[#0B1F3A]">
                  3-Route Corridor Evaluation
                </h2>
                <p className="text-xs leading-relaxed text-[#475569]">
                  Evaluates up to 3 distinct US highway alternatives with weather checkpoints
                  sampled every 10, 25, or 50 miles at each checkpoint&apos;s exact ETA.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2 p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#B45309]">
                  <Truck className="h-5 w-5" />
                </div>
                <h2 className="text-sm font-bold text-[#0B1F3A]">
                  Load-Dependent Wind Escalation
                </h2>
                <p className="text-xs leading-relaxed text-[#475569]">
                  Applies strict DOT-aligned cargo thresholds: winds 45–54 mph with loads over
                  30,000 lb trigger NO TRAVEL; 35–44 mph over 40,000 lb escalate to SEVERE.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2 p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E0E7FF] text-[#1D4ED8]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h2 className="text-sm font-bold text-[#0B1F3A]">
                  Deterministic Safety Ranking
                </h2>
                <p className="text-xs leading-relaxed text-[#475569]">
                  Excludes routes with NO TRAVEL checkpoints and ranks safe alternatives by
                  fewest SEVERE miles, fewest HIGH miles, lowest average risk, and shortest time.
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {analysis && selectedRoute && (
          <div className="space-y-5">
            <RouteComparisonPanel
              analysis={analysis}
              selectedRouteId={selectedRoute.id}
              onSelectRoute={(id) => {
                setSelectedRouteId(id)
                setSelectedCheckpointIndex(0)
              }}
            />

            <ForecastSliderBar
              departureIso={analysis.departure_iso}
              forecastOffsetHours={forecastOffsetHours}
              onOffsetChange={setForecastOffsetHours}
              showHeatmap={showHeatmap}
              onToggleHeatmap={() => setShowHeatmap((v) => !v)}
              heatmapMetric={heatmapMetric}
              onMetricChange={setHeatmapMetric}
            />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <RouteMap
                  analysis={analysis}
                  selectedRouteId={selectedRoute.id}
                  selectedCheckpointIndex={selectedCheckpointIndex}
                  forecastOffsetHours={forecastOffsetHours}
                  showHeatmap={showHeatmap}
                  heatmapMetric={heatmapMetric}
                  onSelectRoute={(id) => {
                    setSelectedRouteId(id)
                    setSelectedCheckpointIndex(0)
                  }}
                  onSelectCheckpoint={setSelectedCheckpointIndex}
                />
              </div>
              <div className="lg:col-span-4">
                <CheckpointInspector
                  route={selectedRoute}
                  selectedCheckpointIndex={selectedCheckpointIndex}
                  onSelectCheckpoint={setSelectedCheckpointIndex}
                />
              </div>
            </div>

            <Tabs defaultValue="analytics" className="space-y-3">
              <TabsList>
                <TabsTrigger value="analytics">Risk Analytics &amp; Timeline</TabsTrigger>
                <TabsTrigger value="alerts">
                  Weather Alerts ({analysis.alerts.length})
                </TabsTrigger>
                <TabsTrigger value="whatif">Load What-If Simulator</TabsTrigger>
              </TabsList>

              <TabsContent value="analytics">
                <RiskAnalyticsPanel analysis={analysis} selectedRoute={selectedRoute} />
              </TabsContent>

              <TabsContent value="alerts">
                <WeatherAlertCenter
                  alerts={analysis.alerts}
                  onJumpToAlert={(routeId, cpIndex) => {
                    setSelectedRouteId(routeId)
                    setSelectedCheckpointIndex(cpIndex)
                  }}
                />
              </TabsContent>

              <TabsContent value="whatif">
                <LoadWhatIfSimulator analysis={analysis} />
              </TabsContent>
            </Tabs>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
