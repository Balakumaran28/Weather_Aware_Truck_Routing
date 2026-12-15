import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { RiskLevel } from '@/types/routing'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

export function formatDuration(minutes: number): string {
  const totalMins = Math.round(minutes)
  const hrs = Math.floor(totalMins / 60)
  const mins = totalMins % 60
  if (hrs === 0) {
    return `${mins}m`
  }
  return `${hrs}h ${mins}m`
}

export function formatEta(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) {
    return isoString
  }
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    hour12: false,
  }) + ' UTC'
}

export function riskLabel(risk: RiskLevel): string {
  return risk === 'NO_TRAVEL' ? 'NO TRAVEL' : risk
}

export function riskHexColor(risk: RiskLevel): string {
  switch (risk) {
    case 'LOW':
      return '#16A34A'
    case 'MODERATE':
      return '#D97706'
    case 'HIGH':
      return '#EA580C'
    case 'SEVERE':
      return '#DC2626'
    case 'NO_TRAVEL':
      return '#7F1D1D'
    case 'UNKNOWN':
      return '#64748B'
  }
}

export function riskBadgeClasses(risk: RiskLevel): string {
  switch (risk) {
    case 'LOW':
      return 'bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]'
    case 'MODERATE':
      return 'bg-[#FEF3C7] text-[#B45309] border-[#FCD34D]'
    case 'HIGH':
      return 'bg-[#FFEDD5] text-[#C2410C] border-[#FDBA74]'
    case 'SEVERE':
      return 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]'
    case 'NO_TRAVEL':
      return 'bg-[#7F1D1D] text-white border-[#450A0A]'
    case 'UNKNOWN':
      return 'bg-[#E2E8F0] text-[#334155] border-[#CBD5E1]'
  }
}
