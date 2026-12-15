import { useEffect, useRef, useState } from 'react'
import { Calendar, Clock, Compass, Loader2, MapPin, Navigation, Weight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { searchLocations } from '@/lib/api'
import type { CheckpointInterval, LocationPoint, RouteAnalyzePayload } from '@/types/routing'

interface RoutePlannerFormProps {
  loading: boolean
  onAnalyze: (payload: RouteAnalyzePayload) => void
}

const INTERVAL_OPTIONS: CheckpointInterval[] = [10, 25, 50]

const CORRIDOR_PRESETS = [
  { label: 'Denver → Kansas City', origin: 'Denver, CO', destination: 'Kansas City, MO' },
  { label: 'Chicago → Atlanta', origin: 'Chicago, IL', destination: 'Atlanta, GA' },
  { label: 'Minneapolis → Fargo', origin: 'Minneapolis, MN', destination: 'Fargo, ND' },
]

function defaultDepartureDate(): string {
  return new Date().toISOString().slice(0, 10)
}

function defaultDepartureTime(): string {
  const now = new Date()
  const hh = String(now.getUTCHours()).padStart(2, '0')
  return `${hh}:00`
}

export function RoutePlannerForm({ loading, onAnalyze }: RoutePlannerFormProps) {
  const [origin, setOrigin] = useState('Denver, CO')
  const [destination, setDestination] = useState('Kansas City, MO')
  const [originCoords, setOriginCoords] = useState<{ lat: number; lon: number } | null>(null)
  const [destCoords, setDestCoords] = useState<{ lat: number; lon: number } | null>(null)
  const [departureDate, setDepartureDate] = useState(defaultDepartureDate)
  const [departureTime, setDepartureTime] = useState(defaultDepartureTime)
  const [loadWeightLb, setLoadWeightLb] = useState('35000')
  const [intervalMiles, setIntervalMiles] = useState<CheckpointInterval>(25)
  const [validationError, setValidationError] = useState<string | null>(null)

  const [originSuggestions, setOriginSuggestions] = useState<LocationPoint[]>([])
  const [destSuggestions, setDestSuggestions] = useState<LocationPoint[]>([])
  const [showOriginDropdown, setShowOriginDropdown] = useState(false)
  const [showDestDropdown, setShowDestDropdown] = useState(false)
  const originTimerRef = useRef<number | null>(null)
  const destTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (originTimerRef.current) window.clearTimeout(originTimerRef.current)
      if (destTimerRef.current) window.clearTimeout(destTimerRef.current)
    }
  }, [])

  const handleOriginChange = (value: string) => {
    setOrigin(value)
    setOriginCoords(null)
    if (originTimerRef.current) window.clearTimeout(originTimerRef.current)
    if (value.trim().length < 2) {
      setOriginSuggestions([])
      setShowOriginDropdown(false)
      return
    }
    originTimerRef.current = window.setTimeout(async () => {
      try {
        const items = await searchLocations(value)
        setOriginSuggestions(items)
        setShowOriginDropdown(items.length > 0)
      } catch {
        setOriginSuggestions([])
      }
    }, 300)
  }

  const handleDestChange = (value: string) => {
    setDestination(value)
    setDestCoords(null)
    if (destTimerRef.current) window.clearTimeout(destTimerRef.current)
    if (value.trim().length < 2) {
      setDestSuggestions([])
      setShowDestDropdown(false)
      return
    }
    destTimerRef.current = window.setTimeout(async () => {
      try {
        const items = await searchLocations(value)
        setDestSuggestions(items)
        setShowDestDropdown(items.length > 0)
      } catch {
        setDestSuggestions([])
      }
    }, 300)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setValidationError(null)

    if (origin.trim().length < 2) {
      setValidationError('Please enter a valid US origin city or address.')
      return
    }
    if (destination.trim().length < 2) {
      setValidationError('Please enter a valid US destination city or address.')
      return
    }
    if (!departureDate || !departureTime) {
      setValidationError('Please specify both departure date and time.')
      return
    }
    const weight = Number(loadWeightLb)
    if (Number.isNaN(weight) || weight < 0 || weight > 200000) {
      setValidationError('Load weight must be between 0 and 200,000 lb.')
      return
    }

    onAnalyze({
      origin: origin.trim(),
      destination: destination.trim(),
      departure_date: departureDate,
      departure_time: departureTime,
      load_weight_lb: weight,
      checkpoint_interval_miles: intervalMiles,
      ...(originCoords ? { origin_lat: originCoords.lat, origin_lon: originCoords.lon } : {}),
      ...(destCoords ? { destination_lat: destCoords.lat, destination_lon: destCoords.lon } : {}),
    })
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[#0F766E]" />
          <CardTitle>Dispatch Route Planner</CardTitle>
        </div>
        <div className="hidden flex-wrap gap-1.5 sm:flex">
          {CORRIDOR_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setOrigin(preset.origin)
                setDestination(preset.destination)
                setOriginCoords(null)
                setDestCoords(null)
              }}
              className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#334155] hover:border-[#0F766E] hover:text-[#0F766E] cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="relative">
              <label
                htmlFor="origin-input"
                className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#334155]"
              >
                <MapPin className="h-3.5 w-3.5 text-[#0F766E]" />
                US Origin
              </label>
              <Input
                id="origin-input"
                value={origin}
                onChange={(e) => handleOriginChange(e.target.value)}
                onBlur={() => window.setTimeout(() => setShowOriginDropdown(false), 180)}
                placeholder="e.g. Denver, CO"
                autoComplete="off"
              />
              {showOriginDropdown && originSuggestions.length > 0 && (
                <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-[#CBD5E1] bg-white py-1 shadow-lg">
                  {originSuggestions.map((item, idx) => (
                    <li key={`${item.lat}-${item.lon}-${idx}`}>
                      <button
                        type="button"
                        onMouseDown={() => {
                          setOrigin(item.label)
                          setOriginCoords({ lat: item.lat, lon: item.lon })
                          setShowOriginDropdown(false)
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-[#0B1F3A] hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="relative">
              <label
                htmlFor="destination-input"
                className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#334155]"
              >
                <Navigation className="h-3.5 w-3.5 text-[#0F766E]" />
                US Destination
              </label>
              <Input
                id="destination-input"
                value={destination}
                onChange={(e) => handleDestChange(e.target.value)}
                onBlur={() => window.setTimeout(() => setShowDestDropdown(false), 180)}
                placeholder="e.g. Kansas City, MO"
                autoComplete="off"
              />
              {showDestDropdown && destSuggestions.length > 0 && (
                <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-[#CBD5E1] bg-white py-1 shadow-lg">
                  {destSuggestions.map((item, idx) => (
                    <li key={`${item.lat}-${item.lon}-${idx}`}>
                      <button
                        type="button"
                        onMouseDown={() => {
                          setDestination(item.label)
                          setDestCoords({ lat: item.lat, lon: item.lon })
                          setShowDestDropdown(false)
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-[#0B1F3A] hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="departure-date"
                className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#334155]"
              >
                <Calendar className="h-3.5 w-3.5 text-[#0F766E]" />
                Departure Date
              </label>
              <Input
                id="departure-date"
                type="date"
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="departure-time"
                className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#334155]"
              >
                <Clock className="h-3.5 w-3.5 text-[#0F766E]" />
                Departure Time (UTC)
              </label>
              <Input
                id="departure-time"
                type="time"
                value={departureTime}
                onChange={(e) => setDepartureTime(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="load-weight"
                className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#334155]"
              >
                <Weight className="h-3.5 w-3.5 text-[#0F766E]" />
                Load Weight (lb)
              </label>
              <Input
                id="load-weight"
                type="number"
                min={0}
                max={200000}
                step={500}
                value={loadWeightLb}
                onChange={(e) => setLoadWeightLb(e.target.value)}
              />
            </div>

            <div>
              <span className="mb-1 block text-xs font-semibold text-[#334155]">
                Checkpoint Interval
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-1">
                {INTERVAL_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setIntervalMiles(opt)}
                    className={`rounded-md py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      intervalMiles === opt
                        ? 'bg-[#0B1F3A] text-white'
                        : 'text-[#475569] hover:bg-white'
                    }`}
                  >
                    {opt} mi
                  </button>
                ))}
              </div>
            </div>
          </div>

          {validationError && (
            <p className="rounded-lg border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
              {validationError}
            </p>
          )}

          <div className="flex items-center justify-end">
            <Button type="submit" disabled={loading} className="w-full sm:w-auto">
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Analyzing Routes & Weather...</span>
                </>
              ) : (
                <span>Analyze Safest Routes</span>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
