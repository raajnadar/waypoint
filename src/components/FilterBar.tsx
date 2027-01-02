import { useTheme, useWindowDimensions } from '@rootnative/core'
import {
  Badge,
  Button,
  Chip,
  Column,
  IconButton,
  Row,
  Typography,
} from '@rootnative/material3'
import { BottomSheet } from '@rootnative/material3/bottom-sheet'
import type { MaterialTheme } from '@rootnative/material3/theme'
import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type RefObject,
  type ComponentRef,
} from 'react'
import {
  Keyboard,
  Platform,
  ScrollView,
  View,
  type ViewStyle,
} from 'react-native'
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
import { useBarButton } from './barButton'
import { FindField } from './FindField'
import { GradeMark } from './GradeMark'
import { KmField } from './KmField'
import { useWideSheet } from './sheetLayout'
import { OVERLAY_HOST, Tip } from './Tip'
import { WindowPanel } from './WindowPanel'

/**
 * The sheet legend: which plates are on the desk, and in which order. Every
 * chip is `variant="filter"`, the one variant that owns a `selected` state,
 * and the Survey look comes from the theme tokens the chip already reads.
 */

export type SortKey = 'height' | 'gain' | 'ascent' | 'near'

export interface TrekFilter {
  difficulty: Difficulty | null
  season: Season | null
  /**
   * The farthest a base village may be from its railway station, in km. Null
   * keeps every trek.
   */
  stationKm: number | null
  /** Null keeps the order of the data. */
  sort: SortKey | null
  /** The text in the find field, as typed. */
  query: string
}

export const NO_FILTER: TrekFilter = {
  difficulty: null,
  season: null,
  stationKm: null,
  sort: null,
  query: '',
}

const DIFFICULTIES: Difficulty[] = ['easy', 'moderate', 'hard']
const SEASONS: Season[] = ['monsoon', 'winter', 'summer']
/** The station limit when the reader types none. */
const DEFAULT_STATION_KM = 10

/** `near` uses the location from the top bar, or asks for the device's. */
const SORTS: SortKey[] = ['height', 'gain', 'ascent', 'near']

/**
 * Which plates come first. A chip shows only the figure, the same word as on
 * the plate, so the row fits a phone. The count line and the chip's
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
  /** The station limit in whole km. */
  station?: string
  sort?: string
  q?: string
}

/** The filter a URL asks for. An unknown value leaves its axis unfiltered. */
export function filterFromParams(params: FilterParams): TrekFilter {
  return {
    difficulty: pick(DIFFICULTIES, params.grade),
    season: pick(SEASONS, params.season),
    stationKm: wholeKm(params.station),
    sort: pick(SORTS, params.sort),
    query: params.q ?? '',
  }
}

/** The query params for a filter. `undefined` drops a key from the URL. */
export function filterToParams(filter: TrekFilter) {
  return {
    grade: filter.difficulty ?? undefined,
    season: filter.season ?? undefined,
    station: filter.stationKm?.toString(),
    sort: filter.sort ?? undefined,
    q: filter.query || undefined,
  }
}

function pick<T extends string>(values: readonly T[], value?: string) {
  return values.find((candidate) => candidate === value) ?? null
}

/** Whole km from 1 to 999, or null for any other text. */
function wholeKm(text = '') {
  return /^[1-9]\d{0,2}$/.test(text) ? Number(text) : null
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
 * From the railway station of the route to its base village, in a straight
 * line. Undefined when the data has no station.
 */
export function stationDistanceKm({ station, baseLat, baseLon }: Route) {
  if (!station) return undefined
  return distanceKm(station, { lat: baseLat, lon: baseLon })
}

/** True when this one route has the grade and is close enough to its station. */
function routeFits(route: Route, { difficulty, stationKm }: TrekFilter) {
  return (
    (difficulty === null || route.difficulty === difficulty) &&
    (stationKm === null || (stationDistanceKm(route) ?? Infinity) <= stationKm)
  )
}

/**
 * Treks that match the filter. A null field means that axis is unfiltered. A
 * trek matches the grade and the station limit when one of its routes fits
 * both.
 */
export function applyFilter(treks: EnrichedTrek[], filter: TrekFilter) {
  const words = queryWords(filter.query)

  return treks.filter((trek) => {
    const text = words.length > 0 ? trekText(trek) : ''

    return (
      trek.routes.some((route) => routeFits(route, filter)) &&
      (filter.season === null || trek.season.includes(filter.season)) &&
      words.every((word) => text.includes(word))
    )
  })
}

/**
 * The route the plate shows: the first one that fits the grade and the station
 * limit, or the usual route with neither set. A route that fits and that the
 * find text names comes before it, so a search for a base village shows the
 * way up from that village.
 */
export function routeForFilter(trek: Trek, filter: TrekFilter) {
  const fitting = trek.routes.filter((route) => routeFits(route, filter))
  const candidates = fitting.length > 0 ? fitting : trek.routes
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
  /** How many treks match, for the button that closes the sheet. */
  matches: number
  /** False hides the station filter: an old copy of the data has no stations. */
  hasStations: boolean
}

/** The chip axes that the filter sets, as caption and value. */
function activeAxes(filter: TrekFilter, level: DetailLevel) {
  const { sort, stationKm } = filter
  const axes: [string, string | null][] = [
    ['Difficulty', filter.difficulty],
    ['Season', filter.season],
    ['Station', stationKm === null ? null : `within ${stationKm} km`],
    ['Sort by', sort === null ? null : sortWord(sort, level)],
  ]
  return axes.filter((axis): axis is [string, string] => axis[1] !== null)
}

/** The filter with no chip set. The find field has a clear button of its own. */
function withoutChips(filter: TrekFilter): TrekFilter {
  return { ...NO_FILTER, query: filter.query }
}

/** A narrower window has no room for the long placeholder. */
const LONG_PLACEHOLDER_MIN_WIDTH = 400

/**
 * The find field and the button that opens the filters. Under them, only when
 * a filter is set, what is set and a reset.
 */
export function FilterBar({
  filter,
  onChange,
  matches,
  hasStations,
}: FilterBarProps) {
  const theme = useTheme<MaterialTheme>()
  const { width } = useWindowDimensions()
  const [open, setOpen] = useState(false)
  const anchor = useRef<ComponentRef<typeof View>>(null)
  const active = activeAxes(filter, useDetailLevel())

  return (
    <Column gap="sm">
      <Row gap="sm" align="center">
        <FindField
          query={filter.query}
          onChange={(query) => onChange({ ...filter, query })}
          label="Find a trek"
          placeholder={
            width < LONG_PLACEHOLDER_MIN_WIDTH
              ? 'Name or village'
              : 'Name, district or village'
          }
        />
        <View ref={anchor}>
          <FiltersButton
            open={open}
            count={active.length}
            onPress={() => {
              if (Platform.OS !== 'web') Keyboard.dismiss()
              setOpen(!open)
            }}
          />
        </View>
      </Row>

      {active.length > 0 ? (
        <Row gap="sm" align="center">
          <Typography
            variant="labelSmall"
            color={theme.colors.onSurfaceVariant}
            style={{ flexShrink: 1 }}
          >
            {active.map(([label, value]) => `${label}: ${value}`).join(' · ')}
          </Typography>
          <Button
            variant="text"
            onPress={() => onChange(withoutChips(filter))}
            accessibilityLabel="Reset the filters"
          >
            Reset
          </Button>
        </Row>
      ) : null}

      <FilterPopup
        visible={open}
        onClose={() => setOpen(false)}
        filter={filter}
        onChange={onChange}
        matches={matches}
        hasStations={hasStations}
        anchor={anchor}
      />
    </Column>
  )
}

const TITLE = 'Filters'

const PANEL_WIDTH = 380

const SHEET_PADDING: ViewStyle = { paddingHorizontal: 24 }

interface FilterPopupProps extends FilterBarProps {
  visible: boolean
  onClose: () => void
  /** The box of the button that opens it. */
  anchor: RefObject<ComponentRef<typeof View> | null>
}

/**
 * All the chips, in a sheet from the bottom, or in a panel under the button on
 * a wide web window. A chip filters at once. The sheet covers the list, so the
 * button at its end counts the treks.
 */
function FilterPopup({
  visible,
  onClose,
  filter,
  onChange,
  matches,
  hasStations,
  anchor,
}: FilterPopupProps) {
  const wide = useWideSheet()
  const level = useDetailLevel()
  const closeLabel = `Show ${matches} ${matches === 1 ? 'trek' : 'treks'}`

  const reset = (
    <Button
      variant="text"
      disabled={activeAxes(filter, level).length === 0}
      onPress={() => onChange(withoutChips(filter))}
      accessibilityLabel="Reset the filters"
    >
      Reset
    </Button>
  )

  // Pressing the selected chip clears that axis, so the row needs no "All"
  // chip.
  function toggle<K extends ChipAxis>(key: K, value: TrekFilter[K]) {
    onChange({ ...filter, [key]: filter[key] === value ? null : value })
  }

  const legend = (
    <Column gap="lg">
      <Legend
        label="Difficulty"
        values={DIFFICULTIES}
        selected={filter.difficulty}
        onToggle={(value) => toggle('difficulty', value)}
        mark={(value) => <GradeMark grade={value} />}
      />
      <Legend
        label="Season"
        values={SEASONS}
        selected={filter.season}
        onToggle={(value) => toggle('season', value)}
      />
      {hasStations ? (
        <StationLegend filter={filter} onChange={onChange} />
      ) : null}
      <Legend
        label="Sort by"
        values={SORTS}
        selected={filter.sort}
        onToggle={(value) => toggle('sort', value)}
        display={(value) => sortWord(value, level)}
        describe={(value) =>
          `sort by ${sortWord(value, level)}, ${SORT_ORDER[value]}`
        }
      />
    </Column>
  )

  if (Platform.OS === 'web' && wide) {
    return (
      <WindowPanel
        visible={visible}
        onClose={onClose}
        title={TITLE}
        anchor={anchor}
        width={PANEL_WIDTH}
        action={reset}
      >
        {legend}
      </WindowPanel>
    )
  }

  return (
    <BottomSheet
      visible={visible}
      onDismiss={onClose}
      hostName={OVERLAY_HOST}
      accessibilityLabel={TITLE}
    >
      <Typography variant="titleLarge" level={2} style={SHEET_PADDING}>
        {TITLE}
      </Typography>
      <ScrollView
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerStyle={[SHEET_PADDING, { paddingVertical: 16 }]}
        // A chip takes the first tap while the number keyboard is open.
        keyboardShouldPersistTaps="handled"
      >
        {legend}
      </ScrollView>
      <Row
        justify="space-between"
        align="center"
        style={[SHEET_PADDING, { paddingBottom: 16 }]}
      >
        {reset}
        <Button variant="filled" onPress={onClose}>
          {closeLabel}
        </Button>
      </Row>
    </BottomSheet>
  )
}

const NEAR_STATION = ['near a station'] as const

/** The list waits this long after a key, so `15` doesn't filter by 1 first. */
const KM_SETTLE_MS = 400

/** The station chip and, while it is on, a field for another limit. */
function StationLegend({
  filter,
  onChange,
}: Pick<FilterBarProps, 'filter' | 'onChange'>) {
  const theme = useTheme<MaterialTheme>()
  const { stationKm } = filter
  const on = stationKm !== null
  // Null until the reader types. Then the field keeps its own text, so an
  // empty field stays empty while the limit is the default.
  const [typed, setTyped] = useState<string | null>(null)
  const typedKm =
    typed === null ? stationKm : (wholeKm(typed) ?? DEFAULT_STATION_KM)

  const apply = useRef(() => {})
  useEffect(() => {
    apply.current = () => {
      if (on && typedKm !== stationKm) {
        onChange({ ...filter, stationKm: typedKm })
      }
    }
  })
  useEffect(() => {
    if (typed === null) return
    const timer = setTimeout(() => apply.current(), KM_SETTLE_MS)
    return () => clearTimeout(timer)
  }, [typed])
  // The sheet can close before the wait ends, and the limit must still apply.
  useEffect(() => () => apply.current(), [])

  return (
    <Column gap="sm">
      <Legend
        label="Railway station"
        values={NEAR_STATION}
        selected={on ? NEAR_STATION[0] : null}
        onToggle={() => {
          setTyped(null)
          onChange({ ...filter, stationKm: on ? null : DEFAULT_STATION_KM })
        }}
        describe={(value) => value}
      />
      {on ? (
        <>
          <KmField
            label="Within"
            value={
              typed ??
              (stationKm === DEFAULT_STATION_KM ? '' : String(stationKm))
            }
            onChange={setTyped}
            placeholder={String(DEFAULT_STATION_KM)}
          />
          <Typography variant="bodySmall" color={theme.colors.onSurfaceVariant}>
            In a straight line from the station to the base village. The road is
            longer.
          </Typography>
        </>
      ) : null}
    </Column>
  )
}

interface FiltersButtonProps {
  open: boolean
  /** How many chip axes the filter sets. */
  count: number
  onPress: () => void
}

function FiltersButton({ open, count, onPress }: FiltersButtonProps) {
  const theme = useTheme<MaterialTheme>()
  const barButton = useBarButton()

  return (
    <Badge
      label={count}
      visible={count > 0}
      containerColor={theme.colors.primary}
      contentColor={theme.colors.onPrimary}
      accessibilityLabel={`${count} set`}
    >
      <Tip text={TITLE}>
        <IconButton
          {...barButton}
          icon="tune-variant"
          onPress={onPress}
          accessibilityLabel={TITLE}
          aria-expanded={open}
        />
      </Tip>
    </Badge>
  )
}

interface LegendProps<T extends string> {
  label: string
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
}

/** One axis of the legend: its caption and its chips. */
export function Legend<T extends string>({
  label,
  values,
  selected,
  onToggle,
  display = (value) => value,
  describe = (value) => `${label.toLowerCase()} ${display(value)}`,
  mark,
}: LegendProps<T>) {
  const theme = useTheme<MaterialTheme>()

  return (
    <Column gap="sm">
      <Typography
        variant="titleSmall"
        level={3}
        color={theme.colors.onSurfaceVariant}
      >
        {label}
      </Typography>
      <Row gap="sm" wrap>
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
                selected === value
                  ? theme.colors.primary
                  : theme.colors.outline,
              borderRadius: theme.shape.cornerFull,
            }}
          >
            {capitalise(display(value))}
          </Chip>
        ))}
      </Row>
    </Column>
  )
}
