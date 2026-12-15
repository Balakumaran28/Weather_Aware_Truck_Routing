import { jsPDF } from 'jspdf'
import { formatDuration, formatEta, riskLabel } from '@/lib/utils'
import type { RouteAnalysisResponse } from '@/types/routing'

export function exportRouteSafetyPdf(analysis: RouteAnalysisResponse): void {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const margin = 44
  let y = 48

  doc.setFillColor(11, 31, 58)
  doc.rect(0, 0, 612, 76, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text('RouteGuard — Route Safety & Weather Intelligence Report', margin, 36)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`Generated: ${new Date().toUTCString()}`, margin, 56)

  y = 104
  doc.setTextColor(11, 31, 58)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('Trip Parameters', margin, y)
  y += 18

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`Origin: ${analysis.origin.label}`, margin, y)
  y += 15
  doc.text(`Destination: ${analysis.destination.label}`, margin, y)
  y += 15
  doc.text(
    `Departure: ${formatEta(analysis.departure_iso)}   |   Load Weight: ${analysis.load_weight_lb.toLocaleString()} lb   |   Interval: ${analysis.checkpoint_interval_miles} mi`,
    margin,
    y
  )
  y += 24

  doc.setFillColor(analysis.no_safe_route ? 254 : 240, analysis.no_safe_route ? 226 : 253, analysis.no_safe_route ? 226 : 250)
  doc.rect(margin, y, 524, 46, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(analysis.no_safe_route ? 127 : 15, analysis.no_safe_route ? 29 : 118, analysis.no_safe_route ? 29 : 110)
  doc.text(analysis.no_safe_route ? 'DISPATCH HOLD — NO SAFE ROUTE' : 'RECOMMENDED DISPATCH DECISION', margin + 10, y + 16)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(11, 31, 58)
  const wrapped = doc.splitTextToSize(analysis.recommendation_explanation, 504)
  doc.text(wrapped, margin + 10, y + 31)
  y += 64

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('Route Alternatives Comparison', margin, y)
  y += 16

  doc.setFontSize(9)
  analysis.routes.forEach((route) => {
    if (y > 690) {
      doc.addPage()
      y = 48
    }
    const tag = route.is_recommended ? '[RECOMMENDED] ' : route.no_travel_checkpoints > 0 ? '[UNSAFE] ' : ''
    doc.setFont('helvetica', 'bold')
    doc.text(
      `${tag}${route.name}: ${route.distance_miles.toFixed(1)} mi  |  ${formatDuration(route.duration_minutes)}  |  Avg Risk: ${route.average_risk_score?.toFixed(2) ?? 'N/A'}`,
      margin,
      y
    )
    y += 13
    doc.setFont('helvetica', 'normal')
    doc.text(
      `SEVERE: ${route.severe_miles.toFixed(1)} mi   HIGH: ${route.high_miles.toFixed(1)} mi   MODERATE: ${route.moderate_miles.toFixed(1)} mi   LOW: ${route.low_miles.toFixed(1)} mi   NO TRAVEL pts: ${route.no_travel_checkpoints}`,
      margin + 8,
      y
    )
    y += 18
  })

  if (analysis.alerts.length > 0) {
    y += 8
    if (y > 680) {
      doc.addPage()
      y = 48
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text(`Flagged Weather Checkpoints (${analysis.alerts.length})`, margin, y)
    y += 16
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)

    analysis.alerts.slice(0, 25).forEach((alert) => {
      if (y > 720) {
        doc.addPage()
        y = 48
      }
      const line = `${alert.route_name} • Mile ${alert.mile_marker.toFixed(1)} • ${riskLabel(alert.risk)} • ${alert.message}`
      const lines = doc.splitTextToSize(line, 520)
      doc.text(lines, margin, y)
      y += lines.length * 12 + 4
    })
  }

  doc.save(`routeguard-safety-report-${Date.now()}.pdf`)
}
