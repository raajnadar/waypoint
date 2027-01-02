import { useTheme } from '@rootnative/core'
import { Column, Typography } from '@rootnative/material3'
import { Icon } from '@rootnative/material3/icon'
import type { MaterialTheme } from '@rootnative/material3/theme'
import { Link } from 'expo-router'
import { View, type TextStyle, type ViewStyle } from 'react-native'
import {
  FORECAST_DAYS,
  SKY_ICON,
  SKY_LABEL,
  forecastDayLabel,
  forecastDayName,
  forecastWarnings,
  skyOf,
  useForecast,
  type ForecastDay,
  type ForecastWarning,
} from '../data/forecast'
import { useDetailLevel } from '../data/detail'
import type { Trek } from '../data/types'

/** Shown for a figure that isn't known yet. */
const UNKNOWN = '—'

const ICON_SIZE = 18

/**
 * Fixed column widths, so the rows line up as a table. The sky column takes
 * what is left, and its word wraps on a 360pt phone.
 */
const DAY_WIDTH = 52
const TEMP_WIDTH = 64
const RAIN_WIDTH = 56

/**
 * The table stops growing here. On a wide window the sky column took all
 * the width, and the sky word sat far from its figures.
 */
const TABLE: ViewStyle = { maxWidth: 440 }

const ROW: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
  minHeight: 32,
}

const DAY: ViewStyle = { width: DAY_WIDTH }
const SKY: ViewStyle = {
  flex: 1,
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
}
const TEMP: TextStyle = { width: TEMP_WIDTH, textAlign: 'right' }
const RAIN: ViewStyle = { width: RAIN_WIDTH, alignItems: 'flex-end' }

/**
 * Five days at the summit, from Open-Meteo, with a warning for heavy rain or
 * a thunderstorm. While it loads, the rows show `—`, so the block keeps its
 * size and the page doesn't move when the figures arrive.
 */
export function Forecast({ trek }: { trek: Trek }) {
  const theme = useTheme<MaterialTheme>()
  const forecast = useForecast(trek)
  const full = useDetailLevel() === 'full'
  const muted = theme.colors.onSurfaceVariant

  return (
    <Column gap="sm">
      <Typography variant="titleMedium" level={2}>
        {full ? `Forecast at ${trek.elevationM} m` : 'Forecast'}
      </Typography>

      {forecast.status === 'failed' ? (
        <Typography variant="bodySmall" color={muted}>
          No forecast: the network didn&apos;t answer. Try again with a signal.
        </Typography>
      ) : (
        <View style={TABLE}>
          <View style={ROW} importantForAccessibility="no-hide-descendants">
            <Typography variant="labelSmall" color={muted} style={DAY}>
              Day
            </Typography>
            <Typography variant="labelSmall" color={muted} style={{ flex: 1 }}>
              Sky
            </Typography>
            <Typography variant="labelSmall" color={muted} style={TEMP}>
              Max/min
            </Typography>
            <View style={RAIN}>
              <Typography variant="labelSmall" color={muted}>
                Rain
              </Typography>
            </View>
          </View>
          {forecast.status === 'ready'
            ? forecast.days.map((day, index) => (
                <DayRow
                  key={day.date}
                  day={day}
                  today={index === 0}
                  showRainDepth={full}
                />
              ))
            : Array.from({ length: FORECAST_DAYS }, (_, index) => (
                <EmptyRow key={index} />
              ))}
        </View>
      )}

      {forecast.status === 'ready'
        ? forecastWarnings(forecast.days).map((warning) => (
            <Warning
              key={warning.kind}
              warning={warning}
              today={forecast.days[0].date}
            />
          ))
        : null}

      <Typography variant="bodySmall" color={muted}>
        {full
          ? `Temperatures for the summit at ${trek.elevationM} m. The base is warmer. Forecast from `
          : 'For the summit. The base is warmer. Forecast from '}
        <Link
          href="https://open-meteo.com/"
          target="_blank"
          rel="noopener"
          // A nested `Text` gets the font of its parent, but the web gives
          // an `<a>` its own blue.
          style={{
            color: theme.colors.primary,
            textDecorationLine: 'underline',
          }}
        >
          Open-Meteo.com
        </Link>
        .
      </Typography>
    </Column>
  )
}

interface DayRowProps {
  day: ForecastDay
  today: boolean
  /** False to show only the chance of rain, without the millimetres. */
  showRainDepth: boolean
}

function DayRow({ day, today, showRainDepth }: DayRowProps) {
  const theme = useTheme<MaterialTheme>()
  const sky = skyOf(day.code)
  const max = Math.round(day.maxC)
  const min = Math.round(day.minC)
  const rain = Math.round(day.rainMm)

  const name = today ? 'Today' : forecastDayName(day.date)
  const rainText =
    rain > 0
      ? `${day.rainChance}% chance of rain, ${rain} millimetres`
      : `${day.rainChance}% chance of rain`

  return (
    <View
      style={ROW}
      accessible
      accessibilityLabel={`${name}: ${SKY_LABEL[sky]}, high ${max}, low ${min} degrees, ${rainText}.`}
    >
      <Typography variant="labelSmall" style={DAY}>
        {today ? 'Today' : forecastDayLabel(day.date)}
      </Typography>
      <View style={SKY}>
        <Icon
          source={SKY_ICON[sky]}
          size={ICON_SIZE}
          color={theme.colors.onSurfaceVariant}
        />
        <Typography variant="bodySmall" style={{ flexShrink: 1 }}>
          {SKY_LABEL[sky]}
        </Typography>
      </View>
      <Typography variant="labelLargeEmphasized" style={TEMP}>
        {`${max}°/${min}°`}
      </Typography>
      <View style={RAIN}>
        <Typography variant="labelLarge">{`${day.rainChance}%`}</Typography>
        {showRainDepth && rain > 0 ? (
          <Typography
            variant="labelSmall"
            color={theme.colors.onSurfaceVariant}
          >
            {`${rain} mm`}
          </Typography>
        ) : null}
      </View>
    </View>
  )
}

function EmptyRow() {
  return (
    <View style={ROW} importantForAccessibility="no-hide-descendants">
      <Typography variant="labelSmall" style={DAY}>
        {UNKNOWN}
      </Typography>
      <View style={SKY} />
      <Typography variant="labelLarge" style={TEMP}>
        {UNKNOWN}
      </Typography>
      <View style={RAIN}>
        <Typography variant="labelLarge">{UNKNOWN}</Typography>
      </View>
    </View>
  )
}

/** The first day of the forecast is today, the same as in its row. */
function dayList(days: ForecastDay[], today: string) {
  const labels = days.map((day) =>
    day.date === today ? 'today' : forecastDayLabel(day.date),
  )
  return labels.length < 2
    ? labels.join('')
    : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
}

function warningText({ kind, days }: ForecastWarning, today: string) {
  if (kind === 'heavy-rain') {
    const most = Math.round(Math.max(...days.map((day) => day.rainMm)))
    return `Heavy rain ${onDays(days, today)}, up to ${most} mm in a day. Streams rise fast and wet rock is slippery. Choose a different day.`
  }
  return `Thunderstorms ${onDays(days, today)}. Get off the summit and open ridges before a storm comes.`
}

function onDays(days: ForecastDay[], today: string) {
  const list = dayList(days, today)
  return list.startsWith('today') ? list : `on ${list}`
}

function Warning({
  warning,
  today,
}: {
  warning: ForecastWarning
  /** The date of the first forecast day. */
  today: string
}) {
  const theme = useTheme<MaterialTheme>()

  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Icon
        source="alert-outline"
        size={ICON_SIZE}
        color={theme.colors.error}
      />
      <Typography
        variant="bodySmall"
        color={theme.colors.error}
        style={{ flex: 1 }}
      >
        {warningText(warning, today)}
      </Typography>
    </View>
  )
}
