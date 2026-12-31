import { useTheme, useWindowDimensions } from '@rootnative/core'
import { Motion, Presence, Stagger, usePresence } from '@rootnative/inertia'
import { AppBar, Column, Layout, Row, Typography } from '@rootnative/material3'
import { FAB } from '@rootnative/material3/fab'
import type { MaterialTheme } from '@rootnative/material3/theme'
import { router, useIsFocused, useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Platform,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  applyFilter,
  baseDistanceKm,
  FilterBar,
  filterFromParams,
  filterToParams,
  NO_FILTER,
  routeForFilter,
  SORT_ORDER,
  sortTreks,
  stationDistanceKm,
  type FilterParams,
  type SortKey,
  type TrekFilter,
} from '../src/components/FilterBar'
import { LocationButton } from '../src/components/LocationButton'
import { LogoMark } from '../src/components/LogoMark'
import { PageScroll, usePageScroll } from '../src/components/pageScroll'
import { SettingsMenu, SettingsMenuHost } from '../src/components/SettingsMenu'
import {
  degreeSheets,
  SheetIndex,
  SheetLegend,
} from '../src/components/SheetIndex'
import {
  isHiddenMeasure,
  MAIN_COLUMN,
  PAGE_FILL,
  PLATE_GAP,
  SPLIT_ROW,
  stickyColumnStyle,
  useSheetBarInset,
  useSheetContentStyle,
  useSheetHeaderHeights,
  useSheetHeaderSurface,
  useWideSheet,
} from '../src/components/sheetLayout'
import {
  PLATE_ENTER,
  PLATE_EXIT,
  PLATE_FADE,
  PLATE_SHOWN,
  TrekCard,
} from '../src/components/TrekCard'
import { useHydrated } from '../src/components/useHydrated'
import { useSettledText } from '../src/components/useSettledText'
import { useDetailLevel } from '../src/data/detail'
import { findHere, useHere, type Here } from '../src/data/here'
import { pageMetadata, pageTitle, SITE_NAME } from '../src/data/site'
import { seasonAt, seasonMarks, type EnrichedTrek } from '../src/data/types'
import { BUNDLED_TREKS, useTreks } from '../src/data/useTreks'
import { plate } from '../src/theme/motion'

const TITLE = 'Sahyadri Range'

/** The column cap from `expanded` up, where the map sits beside the plates. */
const GALLERY_MAX_WIDTH = 1440

/** The narrowest a plate gets before the grid drops a column, in points. */
const MIN_PLATE_WIDTH = 300

const MAX_COLUMNS = 3

/** How long the find field must stay still before the list filters. */
const SEARCH_SETTLE_MS = 250

const MAP_PANEL_WIDTH = 380

/**
 * The height of the map panel that is not the map: the caption, the legend
 * and the gaps between them, with some room to spare.
 */
const MAP_PANEL_CHROME = 148

const LIST_COLUMN: ViewStyle = { ...MAIN_COLUMN, gap: PLATE_GAP }

const GRID_COLUMN: ViewStyle = { gap: PLATE_GAP }
const GRID_ROWS: ViewStyle = {
  flexDirection: 'row',
  flexWrap: 'wrap',
  gap: PLATE_GAP,
}

/** The order the plates stand in. `data` is the order of the data. */
type PlateOrder = SortKey | 'data'

/** Why the `near` order hasn't changed the plates yet. */
const NEAR_STATUS: Record<Exclude<Here['status'], 'found'>, string> = {
  unknown: 'finding you…',
  finding: 'finding you…',
  denied: 'location is off',
  failed: 'no location',
}

/** The order after the count: ` · highest first`. */
function sortCaption(sort: SortKey | null, here: Here) {
  if (sort === null) return ''
  if (sort === 'near' && here.status !== 'found') {
    return ` · ${NEAR_STATUS[here.status]}`
  }
  return ` · ${SORT_ORDER[sort]}`
}

/** The caption for a saved copy: `Offline · saved 2 Dec`. */
function savedCaption(savedAt: string) {
  const date = new Date(savedAt)
  if (Number.isNaN(date.getTime())) return 'Offline · saved copy'
  const day = date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  })
  return `Offline · saved ${day}`
}

/** How many plates fit side by side in a list of this width. */
function gridColumns(width: number) {
  const fit = Math.floor((width + PLATE_GAP) / (MIN_PLATE_WIDTH + PLATE_GAP))
  return Math.min(Math.max(fit, 1), MAX_COLUMNS)
}

export function generateMetadata() {
  return pageMetadata({
    name: TITLE,
    description: `${BUNDLED_TREKS.length} treks in the Sahyadri range of Maharashtra. Find them by name, sort them, and filter them by grade and season.`,
    path: '/',
  })
}

/**
 * The gallery: every surveyed route as a plate on the sheet.
 *
 * The header is a small `AppBar` at every width. A tall bar on a wide screen
 * put the logo alone on a row above the title. `usePageScroll()` reads
 * whichever thing scrolls — a `ScrollView` on native, the document on web —
 * and `PageScroll` renders the matching body.
 *
 * A plain scroller, not `Motion.FlatList`. `Presence` cannot share a list with
 * virtualisation: an exiting card must stay mounted until its exit finishes,
 * while a virtualising list unmounts rows on its own schedule. The dataset is
 * a few dozen treks, few enough to mount at once.
 *
 * The plates wrap into as many columns as their width allows. From `expanded`
 * up, the index map sits beside them, and a plate and its station light each
 * other under the pointer. The row that holds the map panel is there at every
 * width, so a resize past `expanded` moves the plates on their `layout`
 * transition rather than mounting them again.
 */
export default function GalleryScreen() {
  const theme = useTheme<MaterialTheme>()
  const { treks, loading, savedAt } = useTreks()
  const scroll = usePageScroll()
  const wide = useWideSheet()
  const full = useDetailLevel() === 'full'
  const contentStyle = useSheetContentStyle(PLATE_GAP, GALLERY_MAX_WIDTH)
  const barInset = useSheetBarInset(contentStyle)
  const headerHeights = useSheetHeaderHeights('small')
  // The bar paints nothing until the page moves — see `useSheetHeaderSurface`.
  const headerSurface = useSheetHeaderSurface(scroll.scrollY)
  const { height: windowHeight } = useWindowDimensions()
  const [holdHeight, setHoldHeight] = useState(0)
  const [dealt, setDealt] = useState(false)
  const [gridWidth, setGridWidth] = useState(0)
  const [gridReady, setGridReady] = useState(false)
  const [litId, setLitId] = useState<string | null>(null)

  // From the measured list, not the window: the window width on web includes
  // the scroll bar, and a plate a few points too wide wraps the row.
  const columns = gridColumns(gridWidth)
  const plateWidth =
    columns > 1
      ? Math.floor((gridWidth - (columns - 1) * PLATE_GAP) / columns)
      : undefined

  function handleGridLayout(event: LayoutChangeEvent) {
    if (isHiddenMeasure(event)) return
    setGridWidth(event.nativeEvent.layout.width)
  }

  // The grid renders one column until its first measure. If the plates moved
  // on `layout` then, they would fly from that column into the grid on each
  // load. So they snap to the first measure, and move only after it.
  //
  // The same applies to a return to this screen on web. Below another screen
  // the plates have no size, so `layout` would grow each one from the corner
  // of the window. The plates snap in the update that shows the screen, and
  // `layout` comes back in the next one.
  const focused = useIsFocused()
  useEffect(() => {
    setGridReady(focused && gridWidth > 0)
  }, [focused, gridWidth])

  // The URL holds the filter, so a reload keeps it and a link shares it. The
  // static export renders the full list, so the query waits for hydration.
  const { grade, season, station, sort, q } =
    useLocalSearchParams<FilterParams>()
  const hydrated = useHydrated()

  // A controlled field must get its new text in the same update as the key
  // press. The URL comes back one navigation update later, so the field keeps
  // its own text from the first key, and the URL only seeds it.
  const [typed, setTyped] = useState<string | null>(null)

  // A hosted or saved copy from before the field has no stations. Then a link
  // with a station limit shows every trek, not none.
  const hasStations = useMemo(
    () => treks.some((trek) => trek.routes.some((route) => route.station)),
    [treks],
  )
  const stationParam = hasStations ? station : undefined

  const urlFilter = useMemo(
    () =>
      hydrated
        ? filterFromParams({ grade, season, station: stationParam, sort, q })
        : NO_FILTER,
    [hydrated, grade, season, stationParam, sort, q],
  )
  const query = typed ?? urlFilter.query
  const settledQuery = useSettledText(query, SEARCH_SETTLE_MS, typed === null)

  // The field shows each key. The list and the URL get the settled query, so
  // the cards move once per pause, not once per key.
  const fieldFilter = useMemo(
    () => ({ ...urlFilter, query }),
    [urlFilter, query],
  )
  const filter = useMemo(
    () => ({ ...urlFilter, query: settledQuery }),
    [urlFilter, settledQuery],
  )

  useEffect(() => {
    if (typed === null || settledQuery === (q ?? '')) return
    router.setParams({ q: settledQuery || undefined })
  }, [typed, settledQuery, q])

  const here = useHere()
  const at = here.status === 'found' ? here.at : undefined

  // The prompt comes only when the reader asks for the order, or opens a link
  // that does. The static export renders no filter, so it never asks.
  useEffect(() => {
    if (filter.sort === 'near') findHere()
  }, [filter.sort])

  const visible = useMemo(
    () => sortTreks(applyFilter(treks, filter), filter, at),
    [treks, filter, at],
  )
  const sheets = useMemo(() => degreeSheets(treks).join(', '), [treks])

  // The static export can't know the date of the visit. The marks come from
  // all the treks, not from the plates a filter shows, so a filter never
  // moves a mark from one plate to another.
  const marks = useMemo(
    () => (hydrated ? seasonMarks(treks, seasonAt(new Date())) : null),
    [hydrated, treks],
  )

  // `near` keeps the order of the data until the position comes.
  const order: PlateOrder =
    filter.sort === 'near' && !at ? 'data' : (filter.sort ?? 'data')

  // The cascade belongs to the first deal only. A plate that a filter brings
  // back arrives at once, or the last one waits 350ms behind the others.
  useEffect(() => {
    if (treks.length > 0) setDealt(true)
  }, [treks.length])

  function renderPlate(trek: EnrichedTrek, index: number) {
    // A grade or a station filter can pick a route other than the usual one. The link
    // carries it, so the detail opens on it.
    const route = routeForFilter(trek, filter)
    const href =
      route === trek.routes[0]
        ? `/trek/${trek.id}`
        : `/trek/${trek.id}?route=${route.id}`

    return (
      <Stagger
        key={trek.id}
        interval={0}
        delay={dealt ? 0 : Math.min(index, 6) * 60}
      >
        <TrekCard
          trek={trek}
          route={route}
          loading={loading}
          href={href}
          width={plateWidth}
          animateLayout={focused && gridReady}
          lit={trek.id === litId}
          seasonMark={marks?.get(trek.id)}
          distanceKm={at ? baseDistanceKm(at, route) : undefined}
          stationKm={
            filter.stationKm === null ? undefined : stationDistanceKm(route)
          }
          onHover={(hovered) => setLitId(hovered ? trek.id : null)}
        />
      </Stagger>
    )
  }

  // One key for each list on the page. A new key swaps the whole list, so a
  // filter, a search and a sort all move the plates the same way.
  const listKey = `${order}|${visible.map((trek) => trek.id).join(',')}`

  // Read in the handler, not in render: the offset is a shared value.
  // `setParams` replaces the history entry, so Back leaves the gallery rather
  // than stepping back through each chip the reader pressed.
  function handleFilter(next: TrekFilter) {
    setHoldHeight(scroll.scrollY.value + windowHeight)
    setTyped(next.query)
    // A key press reaches the URL through the effect above, once it settles.
    if (next.query === fieldFilter.query) {
      router.setParams(filterToParams({ ...next, query: settledQuery }))
    }
  }

  return (
    <Layout immersive style={PAGE_FILL}>
      <Head>
        <title>{pageTitle(TITLE)}</title>
      </Head>
      <SettingsMenuHost>
        <PageScroll
          scroll={scroll}
          contentStyle={contentStyle}
          headerHeights={headerHeights}
          minHeight={holdHeight}
          pressWithKeyboard
          header={
            <AppBar
              insetTop
              // The bar names the app. The range is the heading of the page.
              title={SITE_NAME}
              titleLevel={2}
              leading={<LogoMark />}
              style={[headerSurface, barInset]}
              // `headerSurface` draws the band. A container of `AppBar`'s own
              // underneath it would put a solid colour behind the fade.
              containerColor="transparent"
              // `trailing` rather than `actions`: each button opens a menu,
              // where `actions` builds only icon and text buttons.
              trailing={
                <Row gap="xs" align="center">
                  <LocationButton />
                  <SettingsMenu />
                </Row>
              }
            />
          }
        >
          <View style={SPLIT_ROW}>
            <View style={LIST_COLUMN}>
              <Column gap="lg">
                <Typography variant="headlineMedium" level={1}>
                  {TITLE}
                </Typography>
                <FilterBar
                  filter={fieldFilter}
                  onChange={handleFilter}
                  matches={visible.length}
                  hasStations={hasStations}
                />

                {/*
                  Separate parts, so a narrow window wraps between them, not
                  inside one. A phone drops the sheet line: it took a line of
                  its own there.
                */}
                <Row wrap columnGap="lg" rowGap="xs">
                  <Typography
                    variant="labelSmall"
                    color={theme.colors.onSurfaceVariant}
                  >
                    {loading
                      ? 'Loading treks…'
                      : `${visible.length} of ${treks.length} treks${sortCaption(filter.sort, here)}`}
                  </Typography>
                  {wide && full ? (
                    <Typography
                      variant="labelSmall"
                      color={theme.colors.onSurfaceVariant}
                    >
                      Survey of India sheets {sheets}
                    </Typography>
                  ) : null}
                  {savedAt ? (
                    <Typography
                      variant="labelSmall"
                      color={theme.colors.onSurfaceVariant}
                    >
                      {savedCaption(savedAt)}
                    </Typography>
                  ) : null}
                </Row>
              </Column>

              {/*
                One `Stagger` per card carries that card's own position, with
                `delay` rather than `interval`. The cap holds the cascade of
                the first deal to six cards.

                A change of the list doesn't move the plates on `layout`. A
                sort moves almost every plate, some by many screens, and they
                all crossed the page at once, over each other. A filter moved
                them less, so the two changes looked different. `SwappedPlates`
                gives each list a layer of its own instead: the old list
                leaves, then the new one arrives.
              */}
              <View onLayout={handleGridLayout}>
                <SwappedPlates
                  listKey={listKey}
                  style={columns > 1 ? GRID_ROWS : GRID_COLUMN}
                >
                  {visible.map((trek, index) => renderPlate(trek, index))}
                </SwappedPlates>
              </View>

              {visible.length === 0 ? (
                <Typography
                  variant="bodyMedium"
                  color={theme.colors.onSurfaceVariant}
                >
                  No treks match these filters.
                </Typography>
              ) : null}

              {/* The last plate scrolls up clear of the Map button. */}
              {wide ? null : <View style={{ height: MAP_FAB_HEIGHT }} />}
            </View>

            {wide ? (
              <MapPanel
                treks={treks}
                litId={litId}
                onLight={setLitId}
                top={headerHeights.collapsed + contentStyle.padding}
                maxHeight={
                  windowHeight -
                  headerHeights.collapsed -
                  2 * contentStyle.padding -
                  MAP_PANEL_CHROME
                }
              />
            ) : null}
          </View>
        </PageScroll>
        {wide ? null : <MapFab />}
      </SettingsMenuHost>
    </Layout>
  )
}

/**
 * A layer that leaves stays over the new one, so the page keeps its height
 * and the plates of the new order don't wait below the old ones.
 */
const LEAVING_LAYER: ViewStyle = {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  pointerEvents: 'none',
}

/** The new list arrives when the old one has left. */
const LAYER_ARRIVAL = {
  opacity: { ...PLATE_FADE, delay: PLATE_FADE.duration },
  translateY: { ...plate, delay: PLATE_FADE.duration },
}

interface PlateList {
  key: string
  node: ReactNode
}

interface SwappedPlatesProps {
  /** Names the list. A new key swaps the layers. */
  listKey: string
  style: ViewStyle
  /** The plates of the list. */
  children: ReactNode
}

/**
 * The plates, in a layer for each list. A new list mounts a new layer, and
 * the old one leaves. Each change of the list moves this one way: a filter, a
 * search and a sort.
 *
 * The old layer stays over the new one until the next frame, and only then
 * leaves. The commit that mounts the new plates holds the frames, and an
 * animation that started in that commit was over before the next frame. The
 * state lives here, so that next frame renders the two layers, not the page.
 *
 * A second change in that frame keeps the list on the page as the one that
 * leaves, and a change back to it keeps it.
 */
function SwappedPlates({ listKey, style, children }: SwappedPlatesProps) {
  const last = useRef<PlateList>({ key: listKey, node: children })
  const [shownKey, setShownKey] = useState(listKey)
  const [leaving, setLeaving] = useState<PlateList | null>(null)
  if (shownKey !== listKey) {
    setShownKey(listKey)
    // `last` still holds the list of the render before this one.
    const previous = last.current
    setLeaving(leaving?.key === listKey ? null : (leaving ?? previous))
  }
  useEffect(() => {
    last.current = { key: listKey, node: children }
  })
  useEffect(() => {
    if (leaving === null) return
    const frame = requestAnimationFrame(() => setLeaving(null))
    return () => cancelAnimationFrame(frame)
  }, [leaving])

  return (
    <Presence>
      {leaving === null ? null : (
        <PlateLayer key={leaving.key} leaving style={style}>
          {leaving.node}
        </PlateLayer>
      )}
      <PlateLayer key={listKey} waiting={leaving !== null} style={style}>
        {children}
      </PlateLayer>
    </Presence>
  )
}

interface PlateLayerProps {
  style: ViewStyle
  /** True while the new list lies under this one, before this one leaves. */
  leaving?: boolean
  /** True while the old list lies over this one. */
  waiting?: boolean
  children: ReactNode
}

/**
 * The plates in one order. When the order changes, the old layer leaves and
 * the new one arrives, the same as plates that a filter takes away and brings
 * back. The plates of a layer that waits play their own arrival unseen.
 */
function PlateLayer({
  style,
  leaving = false,
  waiting = false,
  children,
}: PlateLayerProps) {
  const presence = usePresence()
  const over = leaving || presence?.isPresent === false

  return (
    <Motion.View
      initial={waiting ? PLATE_ENTER : false}
      animate={waiting ? PLATE_ENTER : PLATE_SHOWN}
      exit={PLATE_EXIT}
      transition={over ? PLATE_FADE : LAYER_ARRIVAL}
      aria-hidden={over}
      style={over ? { ...style, ...LEAVING_LAYER } : style}
    >
      {children}
    </Motion.View>
  )
}

/** The height of an extended FAB. */
const MAP_FAB_HEIGHT = 56

/** Between the Map button and the bottom edge, above the home indicator. */
const MAP_FAB_MARGIN = 16

/**
 * On web the document scrolls, so the button holds its place in the window.
 * On native the page is a `ScrollView`, and the button sits over it.
 */
const FLOAT = {
  position: Platform.OS === 'web' ? 'fixed' : 'absolute',
  left: 0,
  right: 0,
  alignItems: 'center',
  pointerEvents: 'box-none',
} as unknown as ViewStyle

/**
 * Opens the map on a phone, where no map sits beside the plates. It floats
 * at the bottom, so the bar keeps only the location and the settings.
 */
function MapFab() {
  const theme = useTheme<MaterialTheme>()
  const { bottom } = useSafeAreaInsets()

  return (
    <View style={[FLOAT, { bottom: bottom + MAP_FAB_MARGIN }]}>
      <FAB
        icon="map-outline"
        label="Map"
        variant="surface"
        accessibilityLabel="Open the map"
        onPress={() => router.push('/map')}
        // The hairline of a plate, so the button reads as paper of the sheet.
        style={{ borderWidth: 1, borderColor: theme.colors.outline }}
      />
    </View>
  )
}

interface MapPanelProps {
  treks: EnrichedTrek[]
  litId: string | null
  onLight: (id: string | null) => void
  /** Where the panel sticks, from the top of the window. */
  top: number
  /** The tallest the map may get, so the whole panel fits the window. */
  maxHeight: number
}

/** The index to sheets beside the plates, on a wide window. */
function MapPanel({ treks, litId, onLight, top, maxHeight }: MapPanelProps) {
  const theme = useTheme<MaterialTheme>()

  return (
    <View
      style={[
        {
          width: MAP_PANEL_WIDTH,
          gap: 8,
          padding: 12,
          borderRadius: theme.shape.cornerMedium,
          borderWidth: 1,
          borderColor: theme.colors.outline,
          backgroundColor: theme.colors.surfaceContainerLow,
          ...theme.elevation.level1,
        },
        stickyColumnStyle(top),
      ]}
    >
      <Row justify="space-between" align="center">
        <Typography variant="titleMedium" level={2}>
          Map
        </Typography>
        <Typography variant="labelSmall" color={theme.colors.onSurfaceVariant}>
          {treks.length} treks
        </Typography>
      </Row>
      <SheetIndex
        treks={treks}
        // The reader touched a station, not a plate, so the photo fades in
        // place rather than flying out of a plate — see `app/trek/[id].tsx`.
        hrefFor={(trek) => `/trek/${trek.id}?via=map`}
        maxHeight={maxHeight}
        litId={litId}
        onLight={onLight}
        footer={<SheetLegend />}
      />
    </View>
  )
}
