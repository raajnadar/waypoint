import { Chip, Column, Row, Typography } from '@rootnative/components'
import { useTheme } from '@rootnative/core'
import type { Difficulty, EnrichedTrek, Season, Trek } from '../data/types'
import { SURFACE_ALPHA, withAlpha } from '../theme/color'

/**
 * The sheet legend: which plates are on the desk. Every chip is
 * `variant="filter"`, the one variant that owns a `selected` state, and the
 * Survey look comes from the theme tokens the chip already reads.
 */

export interface TrekFilter {
  difficulty: Difficulty | null
  season: Season | null
}

export const NO_FILTER: TrekFilter = { difficulty: null, season: null }

const DIFFICULTIES: Difficulty[] = ['easy', 'moderate', 'hard']
const SEASONS: Season[] = ['monsoon', 'winter', 'summer']

/**
 * The filter as query params. The keys follow the legend captions, so a
 * shared link reads `?grade=hard`, the same word the reader sees.
 */
// A type, not an interface: `useLocalSearchParams` takes only a type that fits
// a string index signature, and an interface never does.
export type FilterParams = {
  grade?: string
  season?: string
}

/** The filter a URL asks for. An unknown value leaves its axis unfiltered. */
export function filterFromParams(params: FilterParams): TrekFilter {
  return {
    difficulty: pick(DIFFICULTIES, params.grade),
    season: pick(SEASONS, params.season),
  }
}

/** The query params for a filter. `undefined` drops a key from the URL. */
export function filterToParams(filter: TrekFilter) {
  return {
    grade: filter.difficulty ?? undefined,
    season: filter.season ?? undefined,
  }
}

function pick<T extends string>(values: readonly T[], value?: string) {
  return values.find((candidate) => candidate === value) ?? null
}

/**
 * Treks that match the filter. A null field means that axis is unfiltered. A
 * trek matches a grade when any of its routes has that grade.
 */
export function applyFilter(treks: EnrichedTrek[], filter: TrekFilter) {
  return treks.filter(
    (trek) =>
      (filter.difficulty === null ||
        trek.routes.some((route) => route.difficulty === filter.difficulty)) &&
      (filter.season === null || trek.season.includes(filter.season)),
  )
}

/** The first route that matches the grade filter, or the usual route. */
export function routeForFilter(trek: Trek, filter: TrekFilter) {
  return (
    trek.routes.find((route) => route.difficulty === filter.difficulty) ??
    trek.routes[0]
  )
}

interface FilterBarProps {
  filter: TrekFilter
  onChange: (filter: TrekFilter) => void
}

export function FilterBar({ filter, onChange }: FilterBarProps) {
  const theme = useTheme()

  // Pressing the selected chip clears that axis, so the row needs no "All"
  // chip and no reset button.
  function toggle<K extends keyof TrekFilter>(key: K, value: TrekFilter[K]) {
    onChange({ ...filter, [key]: filter[key] === value ? null : value })
  }

  return (
    <Column gap="md">
      <Legend
        label="GRADE"
        color={theme.colors.onSurfaceVariant}
        values={DIFFICULTIES}
        selected={filter.difficulty}
        onToggle={(value) => toggle('difficulty', value)}
      />
      <Legend
        label="SEASON"
        color={theme.colors.onSurfaceVariant}
        values={SEASONS}
        selected={filter.season}
        onToggle={(value) => toggle('season', value)}
      />
    </Column>
  )
}

interface LegendProps<T extends string> {
  label: string
  color: string
  values: readonly T[]
  selected: T | null
  onToggle: (value: T) => void
  /** The chip text for a value. Without it the chip shows the value. */
  display?: (value: T) => string
}

/** One axis of the legend: its mono caption and its chips. */
export function Legend<T extends string>({
  label,
  color,
  values,
  selected,
  onToggle,
  display = (value) => value,
}: LegendProps<T>) {
  const theme = useTheme()

  return (
    <Row gap="sm" wrap align="center">
      <Typography variant="labelSmall" color={color}>
        {label}
      </Typography>

      {values.map((value) => (
        <Chip
          key={value}
          variant="filter"
          selected={selected === value}
          onPress={() => onToggle(value)}
          accessibilityLabel={`${label.toLowerCase()} ${display(value)}`}
          // A filter chip paints nothing until it is selected, so the contour
          // runs through an unselected one and its label. This gives it the
          // same veil every other foreground surface carries.
          containerColor={withAlpha(
            selected === value
              ? theme.colors.secondaryContainer
              : theme.colors.surface,
            SURFACE_ALPHA,
          )}
          // `containerColor` also sets the border, so the veil erases the
          // outline. The outline is the chip in this theme, so state it back.
          style={{ borderWidth: 1, borderColor: theme.colors.outline }}
        >
          {display(value)}
        </Chip>
      ))}
    </Row>
  )
}
