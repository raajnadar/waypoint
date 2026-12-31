import { useTheme } from '@rootnative/core'
import { Column, Row, Typography } from '@rootnative/material3'
import { Icon } from '@rootnative/material3/icon'
import type { MaterialTheme } from '@rootnative/material3/theme'
import type { ReactNode } from 'react'
import { View, type ViewStyle } from 'react-native'

/** The icon of each figure, the same on a card and on the trek page. */
export const STAT_ICON = {
  time: 'clock-outline',
  gain: 'trending-up',
  distance: 'map-marker-distance',
  height: 'image-filter-hdr',
  gradient: 'slope-uphill',
  water: 'water-outline',
  season: 'calendar-month-outline',
  base: 'home-map-marker',
  grade: 'speedometer-medium',
  start: 'weather-sunset-up',
} as const

interface IconStatProps {
  icon: string
  value: string
  /** What the figure is, for a screen reader: `Height gain`. */
  name: string
}

/** One figure on a card: an icon and its value, with no caption. */
export function IconStat({ icon, value, name }: IconStatProps) {
  const theme = useTheme<MaterialTheme>()

  return (
    <Row gap="xs" align="center" accessible accessibilityLabel={`${name} ${value}`}>
      <Icon source={icon} size={17} color={theme.colors.onSurfaceVariant} />
      <Typography variant="labelLarge">{value}</Typography>
    </Row>
  )
}

export interface Fact {
  label: string
  value: string
  icon?: string
  /** Shown in place of the value, such as `GradePill`. */
  children?: ReactNode
  /** Shown under the value. */
  note?: ReactNode
}

const FACT_ROW: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'flex-start',
  gap: 10,
}

/** Lines up the icon with the caption beside it. */
const FACT_ICON: ViewStyle = { paddingTop: 2 }

/** One figure on the trek page: an icon, a caption and the value. */
export function FactField({ label, value, icon, children, note }: Fact) {
  const theme = useTheme<MaterialTheme>()

  return (
    <View style={FACT_ROW}>
      {icon ? (
        <View style={FACT_ICON}>
          <Icon source={icon} size={20} color={theme.colors.primary} />
        </View>
      ) : null}
      <Column style={{ flexShrink: 1 }}>
        <Typography variant="labelSmall" color={theme.colors.onSurfaceVariant}>
          {label}
        </Typography>
        {children ?? (
          <Typography variant="labelLargeEmphasized">{value}</Typography>
        )}
        {note}
      </Column>
    </View>
  )
}
