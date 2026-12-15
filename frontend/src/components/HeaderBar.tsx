import { Download, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatEta } from '@/lib/utils'
import type { RouteAnalysisResponse } from '@/types/routing'

interface HeaderBarProps {
  analysis: RouteAnalysisResponse | null
  onExportPdf: () => void
}

export function HeaderBar({ analysis, onExportPdf }: HeaderBarProps) {
  const providers = analysis?.metadata.weather_providers?.join(', ') || ''
  const fetchedAt = analysis?.metadata.forecast_fetched_at_iso

  return (
    <header className="sticky top-0 z-30 border-b border-[#16345C] bg-[#0B1F3A] text-white">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F766E] text-white shadow-xs">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight">RouteGuard</span>
              <span className="hidden rounded bg-[#16345C] px-2 py-0.5 text-[11px] font-medium text-[#5EEAD4] sm:inline-block">
                Fleet Weather Intelligence
              </span>
            </div>
            <p className="text-xs text-[#94A3B8]">Smarter Routes. Safer Journeys.</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {analysis && (
            <div className="hidden items-center gap-2 rounded-lg border border-[#1E3A5F] bg-[#102A4C] px-3 py-1.5 text-xs text-[#CBD5E1] lg:flex">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <span>Source: {providers}</span>
              {fetchedAt && (
                <span className="text-[#94A3B8]">• Updated {formatEta(fetchedAt)}</span>
              )}
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={onExportPdf}
            disabled={!analysis}
            className="border-[#1E3A5F] bg-[#102A4C] text-white hover:bg-[#16345C] hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export PDF</span>
          </Button>
        </div>
      </div>
    </header>
  )
}
