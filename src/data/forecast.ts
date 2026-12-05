import { useEffect, useState } from 'react'
import type { Trek } from './types'

const ENDPOINT = 'https://api.open-meteo.com/v1/forecast'

/** Today and the next four days. */
export const FORECAST_DAYS = 5

/** A forecast younger than this comes from memory, not from the network. */
const FRESH_MS = 30 * 60 * 1000

/**
 * A weak signal in the hills often connects and then stalls. After this
 * time the block says that the forecast failed, and stops its skeleton.
 */
const TIMEOUT_MS = 10 * 1000

/**
 * The IMD line for "heavy rain" in one day, in mm. Streams on a Sahyadri
 * route rise fast above it, and a dry gully can carry a flood.
 */
export const HEAVY_RAIN_MM = 64.5

/** WMO weather codes 95, 96 and 99: a thunderstorm, with or without hail. */
const THUNDER_CODES = new Set([95, 96, 99])

export interface ForecastDay {
  /** The date in India, `2026-12-05`. */
  date: string
  /** The WMO weather code of the day. */
  code: number
  maxC: number
  minC: number
  rainMm: number
  /** The highest chance of rain in the day, in percent. */
  rainChance: number
}

interface ApiDaily {
  time: string[]
  weather_code: number[]
  temperature_2m_max: number[]
  temperature_2m_min: number[]
  precipitation_sum: number[]
  precipitation_probability_max: (number | null)[]
}

/**
 * The forecast for the summit. `elevation` makes Open-Meteo correct the
 * temperature to the summit height, not to the average height of its grid
 * cell, which is lower on a steep peak.
 */
export function forecastUrl(trek: Pick<Trek, 'lat' | 'lon' | 'elevationM'>) {
  const params = new URLSearchParams({
    latitude: String(trek.lat),
    longitude: String(trek.lon),
    elevation: String(trek.elevationM),
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_sum',
      'precipitation_probability_max',
    ].join(','),
    timezone: 'Asia/Kolkata',
    forecast_days: String(FORECAST_DAYS),
  })
  return `${ENDPOINT}?${params}`
}

function parseDays(daily: ApiDaily | undefined): ForecastDay[] {
  if (!daily?.time?.length) throw new Error('The forecast has no days.')

  return daily.time.map((date, index) => ({
    date,
    code: daily.weather_code[index],
    maxC: daily.temperature_2m_max[index],
    minC: daily.temperature_2m_min[index],
    rainMm: daily.precipitation_sum[index] ?? 0,
    rainChance: daily.precipitation_probability_max[index] ?? 0,
  }))
}

const saved = new Map<string, { at: number; days: ForecastDay[] }>()

/** The forecast in memory for this URL, when it is fresh. */
function savedDays(url: string) {
  const entry = saved.get(url)
  return entry && Date.now() - entry.at < FRESH_MS ? entry.days : undefined
}

async function fetchForecast(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}.`)
  const days = parseDays((await response.json())?.daily)
  saved.set(url, { at: Date.now(), days })
  return days
}

export type ForecastState =
  | { status: 'loading' }
  | { status: 'ready'; days: ForecastDay[] }
  | { status: 'failed' }

/**
 * The forecast at the summit of `trek`. It loads after the first render, so
 * the static export always shows the loading state.
 */
export function useForecast(
  trek: Pick<Trek, 'lat' | 'lon' | 'elevationM'>,
): ForecastState {
  const url = forecastUrl(trek)
  const [result, setResult] = useState<{
    url: string
    days?: ForecastDay[]
  }>()

  useEffect(() => {
    if (savedDays(url)) return

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    fetchForecast(url, controller.signal)
      .then((days) => setResult({ url, days }))
      .catch(() => setResult({ url }))
      .finally(() => clearTimeout(timer))

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [url])

  // Memory first, so a return to a trek shows its forecast at once.
  const fresh = savedDays(url)
  if (fresh) return { status: 'ready', days: fresh }
  if (result?.url !== url) return { status: 'loading' }
  return result.days
    ? { status: 'ready', days: result.days }
    : { status: 'failed' }
}

export type Sky =
  | 'clear'
  | 'fair'
  | 'cloud'
  | 'overcast'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy-rain'
  | 'showers'
  | 'thunder'
  | 'snow'

/** The sky of a WMO weather code. */
export function skyOf(code: number): Sky {
  if (code === 0) return 'clear'
  if (code === 1) return 'fair'
  if (code === 2) return 'cloud'
  if (code === 3) return 'overcast'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'drizzle'
  if (code === 65 || code === 67 || code === 82) return 'heavy-rain'
  if (code >= 61 && code <= 67) return 'rain'
  if (code >= 80 && code <= 82) return 'showers'
  if (code >= 95) return 'thunder'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  return 'cloud'
}

export const SKY_LABEL: Record<Sky, string> = {
  clear: 'Clear',
  fair: 'Fair',
  cloud: 'Some cloud',
  overcast: 'Overcast',
  fog: 'Fog',
  drizzle: 'Drizzle',
  rain: 'Rain',
  'heavy-rain': 'Heavy rain',
  showers: 'Showers',
  thunder: 'Thunder',
  snow: 'Snow',
}

/** Material Design Icons names. */
export const SKY_ICON: Record<Sky, string> = {
  clear: 'weather-sunny',
  fair: 'weather-partly-cloudy',
  cloud: 'weather-partly-cloudy',
  overcast: 'weather-cloudy',
  fog: 'weather-fog',
  drizzle: 'weather-rainy',
  rain: 'weather-rainy',
  'heavy-rain': 'weather-pouring',
  showers: 'weather-partly-rainy',
  thunder: 'weather-lightning-rainy',
  snow: 'weather-snowy',
}

export interface ForecastWarning {
  kind: 'heavy-rain' | 'thunder'
  /** The days it applies to, in order. */
  days: ForecastDay[]
}

/**
 * Heavy rain comes first: it closes a route, and a thunderstorm only closes
 * the exposed parts. A day with both shows under heavy rain.
 */
export function forecastWarnings(days: ForecastDay[]): ForecastWarning[] {
  const heavy = days.filter((day) => day.rainMm >= HEAVY_RAIN_MM)
  const thunder = days.filter(
    (day) => THUNDER_CODES.has(day.code) && !heavy.includes(day),
  )

  const warnings: ForecastWarning[] = []
  if (heavy.length) warnings.push({ kind: 'heavy-rain', days: heavy })
  if (thunder.length) warnings.push({ kind: 'thunder', days: thunder })
  return warnings
}

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]

function dateParts(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return { day, weekday }
}

/** `SAT 5`. The dates are already in India, so no offset applies. */
export function forecastDayLabel(date: string) {
  const { day, weekday } = dateParts(date)
  return `${WEEKDAYS[weekday]} ${day}`
}

/** `Saturday 5`, for a screen reader. */
export function forecastDayName(date: string) {
  const { day, weekday } = dateParts(date)
  return `${WEEKDAY_NAMES[weekday]} ${day}`
}
