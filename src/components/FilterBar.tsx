import {
  Badge,
  Button,
  Chip,
  Column,
  IconButton,
  Row,
  Typography,
} from '@rootnative/components'
import { Icon } from '@rootnative/components/icon'
import {
  useBreakpointValue,
  useTheme,
  useWindowDimensions,
} from '@rootnative/core'
import { Motion } from '@rootnative/inertia'
import { useState, type ReactElement } from 'react'
import { Platform, TextInput, View, type TextStyle } from 'react-native'
import type {
  Difficulty,
  EnrichedTrek,
  Route,
  Season,
  Trek,
} from '../data/types'
import { useDetailLevel, type DetailLevel } from '../data/detail'
import { distanceKm, type Point } from '../data/here'
import { capitalise, elevationGain } from '../data/types'
import { SURFACE_ALPHA, withAlpha } from '../theme/color'
import { GradeMark } from './GradeMark'
import { Tip } from './Tip'

/**
 * The sheet legend: which plates are on the desk, and in which order. Every
 * chip is `variant="filter"`, the one variant that owns a `selected` state,
 * and the Survey look comes from the theme tokens the chip already reads.
 */

export type SortKey = 'height' | 'gain' | 'ascent' | 'near'

export interface TrekFilter {
  difficulty: Difficulty | null
  season: Season | null
  /** Null keeps the order of the data. */
  sort: SortKey | null
  /** The text in the find field, as typed. */
  query: string
}

export const NO_FILTER: TrekFilter = {
  difficulty: null,
  season: null,
  sort: null,
  query: '',
}

const DIFFICULTIES: Difficulty[] = ['easy', 'moderate', 'hard']
const SEASONS: Season[] = ['monsoon', 'winter', 'summer']
/** The SORT chips. `near` has its own button, because it uses the location. */
const SORT_CHIPS: SortKey[] = ['height', 'gain', 'ascent']
const SORTS: SortKey[] = [...SORT_CHIPS, 'near']

/**
 * Which plates come first. A chip shows only the figure, the same word as on
 * the plate, so the row of three fits a phone. The count line and the chip's
 * spoken name give the order.
 */
export const SORT_ORDER: Record<SortKey, string> = {
  height: 'highest first',
  gain: 'most gain first',
  ascent: 'quickest first',
  near: 'nearest first',
}

/**
 * The chip word of each sort at the `simple` level, where the plate says
 * `TIME UP` and shows no gain.
 */
const PLAIN_SORT: Record<SortKey, string> = {
  height: 'height',
  gain: 'climb',
  ascent: 'time up',
  near: 'near',
}

function sortWord(sort: SortKey, level: DetailLevel) {
  return level === 'full' ? sort : PLAIN_SORT[sort]
}

/**
 * The filter as query params. The values are the chip words, so a shared link
 * reads `?grade=hard`, the same word the reader sees. `q` is the find text.
 */
// A type, not an interface: `useLocalSearchParams` takes only a type that fits
// a string index signature, and an interface never does.
export type FilterParams = {
  grade?: string
  season?: string
  sort?: string
  q?: string
}

/** The filter a URL asks for. An unknown value leaves its axis unfiltered. */
export function filterFromParams(params: FilterParams): TrekFilter {
  return {
    difficulty: pick(DIFFICULTIES, params.grade),
    season: pick(SEASONS, params.season),
    sort: pick(SORTS, params.sort),
    query: params.q ?? '',
  }
}

/** The query params for a filter. `undefined` drops a key from the URL. */
export function filterToParams(filter: TrekFilter) {
  return {
    grade: filter.difficulty ?? undefined,
    season: filter.season ?? undefined,
    sort: filter.sort ?? undefined,
    q: filter.query || undefined,
  }
}

function pick<T extends string>(values: readonly T[], value?: string) {
  return values.find((candidate) => candidate === value) ?? null
}

/** The words of a query. Each word must match, so more words find fewer treks. */
function queryWords(query: string) {
  return query.toLowerCase().split(/\s+/).filter(Boolean)
}

function routeText(route: Route) {
  return `${route.name} ${route.baseVillage}`.toLowerCase()
}

/** The text of the trek itself: its names and its district. */
function ownText(trek: Trek) {
  return [trek.name, trek.nameMr, trek.subtitle, trek.district]
    .join(' ')
    .toLowerCase()
}

/** The text a query looks in: the trek and each way up. */
function trekText(trek: Trek) {
  return [ownText(trek), ...trek.routes.map(routeText)].join(' ')
}

/**
 * Treks that match the filter. A null field means that axis is unfiltered. A
 * trek matches a grade when any of its routes has that grade.
 */
export function applyFilter(treks: EnrichedTrek[], filter: TrekFilter) {
  const words = queryWords(filter.query)

  return treks.filter((trek) => {
    const text = words.length > 0 ? trekText(trek) : ''

    return (
      (filter.difficulty === null ||
        trek.routes.some((route) => route.difficulty === filter.difficulty)) &&
      (filter.season === null || trek.season.includes(filter.season)) &&
      words.every((word) => text.includes(word))
    )
  })
}

/**
 * The route the plate shows. With a grade filter, it is the first route of
 * that grade, and with no grade filter, the usual route. A route of that grade
 * that the find text names comes before it, so a search for a base village
 * shows the way up from that village.
 */
export function routeForFilter(trek: Trek, filter: TrekFilter) {
  const graded = trek.routes.filter(
    (route) => route.difficulty === filter.difficulty,
  )
  const candidates = graded.length > 0 ? graded : trek.routes
  // A word that the trek's own text holds says nothing about the route:
  // `har` finds Harihar, and must not pick its Harshewadi route.
  const own = ownText(trek)
  const routeWords = queryWords(filter.query).filter(
    (word) => !own.includes(word),
  )
  const named = candidates.find((route) =>
    routeWords.some((word) => routeText(route).includes(word)),
  )

  return named ?? candidates[0]
}

interface Plate {
  trek: Trek
  route: Route
}

type FigureSort = Exclude<SortKey, 'near'>

const COMPARE: Record<FigureSort, (a: Plate, b: Plate) => number> = {
  height: (a, b) => b.trek.elevationM - a.trek.elevationM,
  gain: (a, b) =>
    elevationGain(b.trek, b.route) - elevationGain(a.trek, a.route),
  // The short end of the range first: it is the number a reader scans down
  // the plates. The long end breaks a tie.
  ascent: (a, b) =>
    a.route.ascentHours[0] - b.route.ascentHours[0] ||
    a.route.ascentHours[1] - b.route.ascentHours[1],
}

/** From the reader to the base village of the route, in a straight line. */
export function baseDistanceKm(here: Point, route: Route) {
  return distanceKm(here, { lat: route.baseLat, lon: route.baseLon })
}

/**
 * The treks in the sort order of the filter. Gain, ascent and distance read
 * the route the plate shows. A tie keeps the order of the data. `near` keeps
 * the order of the data until `here` is known.
 */
export function sortTreks<T extends Trek>(
  treks: T[],
  filter: TrekFilter,
  here?: Point,
) {
  const { sort } = filter
  if (sort === null) return treks

  if (sort === 'near') {
    if (!here) return treks
    return treks
      .map((trek) => ({
        trek,
        km: baseDistanceKm(here, routeForFilter(trek, filter)),
      }))
      .sort((a, b) => a.km - b.km)
      .map(({ trek }) => trek)
  }

  return treks
    .map((trek) => ({ trek, route: routeForFilter(trek, filter) }))
    .sort(COMPARE[sort])
    .map(({ trek }) => trek)
}

/** The legend rows whose chips the reader toggles. */
type ChipAxis = 'difficulty' | 'season' | 'sort'

interface FilterBarProps {
  filter: TrekFilter
  onChange: (filter: TrekFilter) => void
}

/**
 * The chip axes that the filter sets, as caption and value. `near` shows on
 * its own button, so the legend doesn't count it.
 */
function activeAxes(filter: TrekFilter, level: DetailLevel) {
  const { sort } = filter
  const axes: [string, string | null][] = [
    ['Difficulty', filter.difficulty],
    ['Season', filter.season],
    ['Sort by', sort === null || sort === 'near' ? null : sortWord(sort, level)],
  ]
  return axes.filter((axis): axis is [string, string] => axis[1] !== null)
}

export function FilterBar({ filter, onChange }: FilterBarProps) {
  const theme = useTheme()
  const color = theme.colors.onSurfaceVariant
  // On a phone the three chip rows took the top half of the first screen, so
  // they stay closed under a toggle there.
  const compact = useBreakpointValue({ compact: true, medium: false })
  // Beside the caption column, the grade chips need a 400pt window: a 360pt
  // or 375pt phone wrapped the grade and season rows. The phone legend opens
  // only on a press, so the export never renders this choice.
  const { width } = useWindowDimensions()
  const captionAbove = compact && width < SIDE_CAPTION_MIN_WIDTH
  const [open, setOpen] = useState(false)
  const level = useDetailLevel()
  const active = activeAxes(filter, level)

  // Pressing the selected chip clears that axis, so the row needs no "All"
  // chip and no reset button.
  function toggle<K extends ChipAxis>(key: K, value: TrekFilter[K]) {
    onChange({ ...filter, [key]: filter[key] === value ? null : value })
  }

  const find = (
    <Find
      query={filter.query}
      onChange={(query) => onChange({ ...filter, query })}
      short={captionAbove}
    />
  )

  const near = (
    <NearToggle
      on={filter.sort === 'near'}
      onToggle={() =>
        onChange({ ...filter, sort: filter.sort === 'near' ? null : 'near' })
      }
    />
  )

  const legend = (
    <>
      <Legend
        label="Difficulty"
        color={color}
        captionAbove={captionAbove}
        values={DIFFICULTIES}
        selected={filter.difficulty}
        onToggle={(value) => toggle('difficulty', value)}
        mark={(value) => <GradeMark grade={value} />}
      />
      <Legend
        label="Season"
        color={color}
        captionAbove={captionAbove}
        values={SEASONS}
        selected={filter.season}
        onToggle={(value) => toggle('season', value)}
      />
      <Legend
        label="Sort by"
        color={color}
        captionAbove={captionAbove}
        values={SORT_CHIPS}
        selected={filter.sort}
        onToggle={(value) => toggle('sort', value)}
        display={(value) => sortWord(value, level)}
        describe={(value) =>
          `sort by ${sortWord(value, level)}, ${SORT_ORDER[value]}`
        }
      />
    </>
  )

  if (!compact) {
    return (
      <Column gap="md">
        <Row gap="sm" align="center">
          {find}
          {near}
        </Row>
        {legend}
      </Column>
    )
  }

  return (
    <Column gap="md">
      <Row gap="sm" align="center">
        {find}
        {near}
        <LegendToggle open={open} count={active.length} onToggle={setOpen} />
      </Row>

      {open ? (
        <Motion.View
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition="fold"
          style={{ gap: theme.spacing.md }}
        >
          {legend}
        </Motion.View>
      ) : active.length > 0 ? (
        <Row gap="sm" align="center">
          <Typography variant="labelSmall" color={color} style={CONTROLS_STYLE}>
            {active.map(([label, value]) => `${label}: ${value}`).join(' · ')}
          </Typography>
          <Button
            variant="text"
            onPress={() =>
              onChange({
                ...filter,
                difficulty: null,
                season: null,
                sort: filter.sort === 'near' ? 'near' : null,
              })
            }
            accessibilityLabel="Clear the difficulty, season and sort"
          >
            Clear
          </Button>
        </Row>
      ) : null}
    </Column>
  )
}

interface LegendToggleProps {
  open: boolean
  /** How many chip axes the filter sets. */
  count: number
  onToggle: (open: boolean) => void
}

/**
 * Opens the chip rows on a phone. The badge counts the axes that the filter
 * sets, so a closed legend still shows that it filters.
 */
function LegendToggle({ open, count, onToggle }: LegendToggleProps) {
  const theme = useTheme()

  return (
    <Badge
      label={count}
      visible={count > 0}
      containerColor={theme.colors.primary}
      contentColor={theme.colors.onPrimary}
      accessibilityLabel={`${count} set`}
    >
      {/*
        Not a `selected` toggle: a selected icon button inverts its shape, so
        the square turns into a round, dark disc. `aria-expanded` carries the
        state, and the fill is the fill of a selected chip.
      */}
      <Tip text="Filters">
        <IconButton
          icon="tune-variant"
          variant="outlined"
          size="small"
          shape="square"
          onPress={() => onToggle(!open)}
          accessibilityLabel="Filters"
          aria-expanded={open}
          containerColor={withAlpha(
            open ? theme.colors.secondaryContainer : theme.colors.surfaceContainerLow,
            SURFACE_ALPHA,
          )}
          // `containerColor` also sets the border, so the veil erases the
          // outline. State it back, the same as on a chip.
          style={{ borderWidth: 1, borderColor: theme.colors.outline }}
        />
      </Tip>
    </Badge>
  )
}

/**
 * Sorts the plates by distance from the reader. Not a `selected` toggle, for
 * the same reason as `LegendToggle`: the fill of a selected chip shows the
 * state, and the square keeps its shape.
 */
function NearToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const theme = useTheme()

  return (
    <Tip text="Sort by nearest">
      <IconButton
        icon="crosshairs-gps"
        variant="outlined"
        size="small"
        shape="square"
        onPress={onToggle}
        accessibilityLabel="Nearest first"
        // The pressed state as the chips state it: a web button takes
        // `aria-pressed`, and native has only `selected`.
        {...(Platform.OS === 'web'
          ? { 'aria-pressed': on }
          : { 'aria-selected': on })}
        containerColor={withAlpha(
          on ? theme.colors.secondaryContainer : theme.colors.surfaceContainerLow,
          SURFACE_ALPHA,
        )}
        style={{ borderWidth: 1, borderColor: theme.colors.outline }}
      />
    </Tip>
  )
}

/** The narrowest window where each chip row fits beside its caption. */
const SIDE_CAPTION_MIN_WIDTH = 400

/** A find field wider than this is mostly empty. */
const FIND_MAX_WIDTH = 480

/**
 * The width of the caption column. It holds the longest caption,
 * `Difficulty`, so the field and each row of chips start on one vertical.
 */
const CAPTION_WIDTH = 64

const CAPTION_STYLE = { width: CAPTION_WIDTH }

/** The controls of a row, beside the caption. Wrapped chips stay in it. */
const CONTROLS_STYLE = { flex: 1, minWidth: 0 }

const FIND_STYLE = { flex: 1, maxWidth: FIND_MAX_WIDTH }

interface FindProps {
  query: string
  onChange: (query: string) => void
  /**
   * A shorter placeholder. Beside two buttons on a 360pt phone, the long one
   * ran out of the field.
   */
  short?: boolean
}

/** The height of the find field, the same as the buttons beside it. */
const FIND_HEIGHT = 40

/**
 * The find field. A plain `TextInput` in a box, not a `TextField`: the MD3
 * field is 56pt high at the least, and readers found it too large on the web.
 */
function Find({ query, onChange, short = false }: FindProps) {
  const theme = useTheme()
  const [focused, setFocused] = useState(false)
  const body = theme.typography.bodyMedium

  return (
    <View
      style={[
        FIND_STYLE,
        {
          height: FIND_HEIGHT,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingStart: 12,
          paddingEnd: 4,
          borderRadius: theme.shape.cornerMedium,
          borderWidth: 1,
          borderColor: focused ? theme.colors.primary : theme.colors.outline,
          backgroundColor: theme.colors.surfaceContainerLow,
        },
      ]}
    >
      <Icon source="magnify" size={20} color={theme.colors.onSurfaceVariant} />
      <TextInput
        value={query}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={short ? 'Name or village' : 'Name, district or village'}
        placeholderTextColor={theme.colors.onSurfaceVariant}
        accessibilityLabel="Find a trek"
        role="searchbox"
        inputMode="search"
        enterKeyHint="search"
        autoCapitalize="none"
        autoCorrect={false}
        style={[
          {
            flex: 1,
            minWidth: 0,
            height: '100%',
            padding: 0,
            fontFamily: body.fontFamily,
            // 16: a smaller size makes Safari on iOS zoom the page on focus.
            fontSize: 16,
            color: theme.colors.onSurface,
          },
          // The box shows the focus, so the input needs no ring of its own.
          Platform.OS === 'web'
            ? ({ outlineStyle: 'none' } as unknown as TextStyle)
            : null,
        ]}
      />
      {query ? (
        <Tip text="Clear">
          <IconButton
            icon="close"
            variant="standard"
            size="extraSmall"
            accessibilityLabel="Clear the search"
            onPress={() => onChange('')}
          />
        </Tip>
      ) : null}
    </View>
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
  /** The spoken name of a chip. Without it, the caption and the chip text. */
  describe?: (value: T) => string
  /**
   * A sign before the chip text. A selected chip shows its checkmark there,
   * so the sign shows only on the chips that aren't selected.
   */
  mark?: (value: T) => ReactElement
  /** Puts the caption over the chips, so the chips get the whole width. */
  captionAbove?: boolean
}

/** One axis of the legend: its mono caption and its chips. */
export function Legend<T extends string>({
  label,
  color,
  values,
  selected,
  onToggle,
  display = (value) => value,
  describe = (value) => `${label.toLowerCase()} ${display(value)}`,
  mark,
  captionAbove = false,
}: LegendProps<T>) {
  const theme = useTheme()

  const chips = (
    // `flex: 1` sizes the row beside the caption. In a column it would take
    // the column's free height, which is none.
    <Row gap="sm" wrap style={captionAbove ? undefined : CONTROLS_STYLE}>
      {values.map((value) => (
        <Chip
          key={value}
          variant="filter"
          selected={selected === value}
          leadingIcon={selected === value ? undefined : mark?.(value)}
          onPress={() => onToggle(value)}
          accessibilityLabel={describe(value)}
          // A filter chip paints nothing until it is selected, so the
          // contour runs through an unselected one and its label. This
          // gives it the same veil every other foreground surface carries.
          containerColor={
            selected === value
              ? theme.colors.primary
              : theme.colors.surfaceContainerLow
          }
          contentColor={
            selected === value ? theme.colors.onPrimary : undefined
          }
          // `containerColor` also sets the border, so the veil erases the
          // outline. The outline is the chip in this theme, so state it
          // back.
          style={{
            borderWidth: 1,
            borderColor:
              selected === value ? theme.colors.primary : theme.colors.outline,
            borderRadius: theme.shape.cornerFull,
          }}
        >
          {capitalise(display(value))}
        </Chip>
      ))}
    </Row>
  )

  if (captionAbove) {
    return (
      <Column gap="xs">
        <Typography variant="labelSmall" color={color}>
          {label}
        </Typography>
        {chips}
      </Column>
    )
  }

  return (
    <Row gap="sm" align="center">
      <Typography variant="labelSmall" color={color} style={CAPTION_STYLE}>
        {label}
      </Typography>
      {chips}
    </Row>
  )
}
