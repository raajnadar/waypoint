import { useTheme } from '@rootnative/core'
import { Column, Typography } from '@rootnative/material3'
import { Icon } from '@rootnative/material3/icon'
import type { MaterialTheme } from '@rootnative/material3/theme'
import { View, type ViewStyle } from 'react-native'
import {
  formatHours,
  type Transit,
  type TransitLeg,
  type TransitMode,
} from '../data/types'
import { NotConfirmed } from './NotConfirmed'

const ICON_SIZE = 18

/** Lines up the icon with the first line of the leg text. */
const ICON_BOX: ViewStyle = { paddingTop: 1 }

const ROW: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'flex-start',
  gap: 8,
}
const TEXT: ViewStyle = { flex: 1, gap: 2 }

const MODE_ICON: Record<TransitMode, string> = {
  train: 'train',
  bus: 'bus',
  jeep: 'jeepney',
  auto: 'rickshaw',
  taxi: 'taxi',
  walk: 'walk',
}

const MODE_WORD: Record<TransitMode, string> = {
  train: 'train',
  bus: 'bus',
  jeep: 'jeep',
  auto: 'auto-rickshaw',
  taxi: 'taxi',
  walk: 'walk',
}

/**
 * The trip to the base village by train, bus or jeep, one leg to a row.
 * Most sources give no timetable, so the last line tells the reader to ask.
 */
export function GettingThere({
  baseVillage,
  transit,
}: {
  baseVillage: string
  transit: Transit
}) {
  const theme = useTheme<MaterialTheme>()
  const muted = theme.colors.onSurfaceVariant

  return (
    <Column gap="sm">
      <Typography variant="titleMedium" level={2}>
        {`Getting to ${baseVillage}`}
      </Typography>

      <Column gap="sm">
        {transit.legs.map((leg, index) => (
          <LegRow
            key={`${index}-${leg.to}`}
            leg={leg}
            previous={transit.legs[index - 1]}
          />
        ))}
      </Column>

      {transit.note ? (
        <Typography variant="bodySmall" color={muted}>
          {transit.note}
        </Typography>
      ) : null}

      <Typography variant="bodySmall" color={muted}>
        This information comes from trek sites. Buses and jeeps change, so ask
        at the bus stand before you go.
      </Typography>

      <NotConfirmed field="transport">
        Not confirmed. Do you know it?
      </NotConfirmed>
    </Column>
  )
}

function LegRow({
  leg,
  previous,
}: {
  leg: TransitLeg
  previous: TransitLeg | undefined
}) {
  const theme = useTheme<MaterialTheme>()
  const muted = theme.colors.onSurfaceVariant
  const title = legTitle(leg, previous)
  const hours = leg.hours ? formatHours(leg.hours) : undefined
  const detail = [hours, leg.note].filter(Boolean).join(' · ')

  return (
    <View
      style={ROW}
      accessible
      accessibilityLabel={[title, hours, leg.note].filter(Boolean).join('. ')}
    >
      <View style={ICON_BOX}>
        <Icon source={MODE_ICON[leg.modes[0]]} size={ICON_SIZE} color={muted} />
      </View>
      <View style={TEXT}>
        <Typography variant="labelLarge">{title}</Typography>
        {detail ? (
          <Typography variant="bodySmall" color={muted}>
            {detail}
          </Typography>
        ) : null}
      </View>
    </View>
  )
}

/**
 * "Bus or jeep to Pachnai". The start shows only where the trip doesn't go
 * on from the end of the leg before.
 */
function legTitle(leg: TransitLeg, previous: TransitLeg | undefined) {
  const words = leg.modes.map((mode) => MODE_WORD[mode]).join(' or ')
  const how = words.charAt(0).toUpperCase() + words.slice(1)
  const from = leg.from && leg.from !== previous?.to ? ` from ${leg.from}` : ''
  return `${how}${from} to ${leg.to}`
}
