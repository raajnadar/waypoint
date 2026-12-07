import {
  AppBar,
  Column,
  IconButton,
  Layout,
  Row,
  Typography,
} from '@rootnative/components'
import { useTheme, useWindowDimensions } from '@rootnative/core'
import { Presence, Stagger } from '@rootnative/inertia'
import { router, useIsFocused, useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import { useEffect, useMemo, useReducer, useState } from 'react'
import { View, type LayoutChangeEvent, type ViewStyle } from 'react-native'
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
  type FilterParams,
  type SortKey,
  type TrekFilter,
} from '../src/components/FilterBar'
import { LampToggle } from '../src/components/LampToggle'
import { PageScroll, usePageScroll } from '../src/components/pageScroll'
import {
  degreeSheets,
  SheetIndex,
  SheetLegend,
} from '../src/components/SheetIndex'
import {
  isHiddenMeasure,
  MAIN_COLUMN,
  PAGE_FILL,
  SPLIT_ROW,
  stickyColumnStyle,
  useSheetBarInset,
  useSheetContentStyle,
  useSheetHeaderHeights,
  useSheetHeaderSurface,
  useWideSheet,
} from '../src/components/sheetLayout'
import { TrekCard } from '../src/components/TrekCard'
import { useHydrated } from '../src/components/useHydrated'
import { useSettledText } from '../src/components/useSettledText'
import { findHere, useHere, type Here } from '../src/data/here'
import { pageMetadata, pageTitle } from '../src/data/site'
import { seasonAt, seasonMarks, type EnrichedTrek } from '../src/data/types'
import { BUNDLED_TREKS, useTreks } from '../src/data/useTreks'

const TITLE = 'Sahyadri Range'

/** The column cap from `expanded` up, where the map sits beside the plates. */
const GALLERY_MAX_WIDTH = 1440

/** The narrowest a plate gets before the grid drops a column, in points. */
const MIN_PLATE_WIDTH = 300

const MAX_COLUMNS = 3

/** The gap between two plates, and between the legend and the plates. */
const GAP = 24

/**
 * The gap between two plates in one column. Tighter than `GAP`: a phone shows
 * about two plates, and each point of gap is a point less of the second one.
 */
const STACK_GAP = 16

/** The wait between two plates of the first deal. */
const DEAL_STEP_MS = 60

/**
 * The wait between two plates when a new order deals them again. A sort
 * answers a press, so the reader must not wait for the first-load pace.
 */
const REDEAL_STEP_MS = 30

/** How long the find field must stay still before the list filters. */
const SEARCH_SETTLE_MS = 250

const MAP_PANEL_WIDTH = 380

/**
 * The height of the map panel that is not the map: the caption, the legend
 * and the gaps between them, with some room to spare.
 */
const MAP_PANEL_CHROME = 96

const LIST_COLUMN: ViewStyle = { ...MAIN_COLUMN, gap: GAP }

const GRID_COLUMN: ViewStyle = { gap: STACK_GAP }
const GRID_ROWS: ViewStyle = {
  flexDirection: 'row',
  flexWrap: 'wrap',
  gap: GAP,
}

/** Why the `near` order hasn't changed the plates yet. */
const NEAR_STATUS: Record<Exclude<Here['status'], 'found'>, string> = {
  unknown: 'FINDING YOU…',
  finding: 'FINDING YOU…',
  denied: 'LOCATION OFF',
  failed: 'NO LOCATION',
}

/** The order after the count: ` · HIGHEST FIRST`. */
function sortCaption(sort: SortKey | null, here: Here) {
  if (sort === null) return ''
  if (sort === 'near' && here.status !== 'found') {
    return ` · ${NEAR_STATUS[here.status]}`
  }
  return ` · ${SORT_ORDER[sort].toUpperCase()}`
}

/** The caption for a saved copy: `OFFLINE · SAVED 2 DEC`. */
function savedCaption(savedAt: string) {
  const date = new Date(savedAt)
  if (Number.isNaN(date.getTime())) return 'OFFLINE · SAVED COPY'
  const day = date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  })
  return `OFFLINE · SAVED ${day.toUpperCase()}`
}

/** How many plates fit side by side in a list of this width. */
function gridColumns(width: number) {
  const fit = Math.floor((width + GAP) / (MIN_PLATE_WIDTH + GAP))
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
 * The header is an `AppBar variant="large"`, which collapses as the list
 * scrolls under it. `usePageScroll()` reads whichever thing scrolls — a
 * `ScrollView` on native, the document on web — and `PageScroll` renders the
 * matching body.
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
  const theme = useTheme()
  const { treks, loading, savedAt } = useTreks()
  const scroll = usePageScroll()
  const wide = useWideSheet()
  const contentStyle = useSheetContentStyle(GAP, GALLERY_MAX_WIDTH)
  const barInset = useSheetBarInset(contentStyle)
  // A phone has no room for the tall bar: it pushed the first plate more
  // than a third down the screen.
  const barVariant = wide ? 'large' : 'small'
  const headerHeights = useSheetHeaderHeights(barVariant)
  // The bar paints nothing until the page moves — see `useSheetHeaderSurface`.
  const headerSurface = useSheetHeaderSurface(scroll.scrollY)
  const { height: windowHeight } = useWindowDimensions()
  const [holdHeight, setHoldHeight] = useState(0)
  const [dealtOrder, setDealtOrder] = useState<string | null>(null)
  const [gridWidth, setGridWidth] = useState(0)
  const [gridReady, setGridReady] = useState(false)
  const [litId, setLitId] = useState<string | null>(null)

  // From the measured list, not the window: the window width on web includes
  // the scroll bar, and a plate a few points too wide wraps the row.
  const columns = gridColumns(gridWidth)
  const plateWidth =
    columns > 1
      ? Math.floor((gridWidth - (columns - 1) * GAP) / columns)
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

  // When an exit ends, `Presence` removes the plate, and the plates after it
  // close the gap. On web, `layout` moves a plate only when the plate renders
  // again, and the removal renders only `Presence`. This update renders the
  // gallery in the same commit, so the plates glide and do not jump.
  const [, plateLeft] = useReducer((count: number) => count + 1, 0)

  // The URL holds the filter, so a reload keeps it and a link shares it. The
  // static export renders the full list, so the query waits for hydration.
  const { grade, season, sort, q } = useLocalSearchParams<FilterParams>()
  const hydrated = useHydrated()

  // A controlled field must get its new text in the same update as the key
  // press. The URL comes back one navigation update later, so the field keeps
  // its own text from the first key, and the URL only seeds it.
  const [typed, setTyped] = useState<string | null>(null)

  const urlFilter = useMemo(
    () => (hydrated ? filterFromParams({ grade, season, sort, q }) : NO_FILTER),
    [hydrated, grade, season, sort, q],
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
  const order =
    filter.sort === 'near' && !at ? 'data' : (filter.sort ?? 'data')

  // The cascade belongs to a deal only: the first one, and each new order. A
  // plate that a filter brings back arrives at once, or the last one waits
  // 350ms behind the others.
  useEffect(() => {
    if (treks.length > 0) setDealtOrder(order)
  }, [treks.length, order])
  const dealing = dealtOrder !== order
  const dealStep = dealtOrder === null ? DEAL_STEP_MS : REDEAL_STEP_MS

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
      <PageScroll
        scroll={scroll}
        contentStyle={contentStyle}
        headerHeights={headerHeights}
        minHeight={holdHeight}
        header={
          <AppBar
            insetTop
            variant={barVariant}
            title={TITLE}
            scrollOffset={scroll.scrollY}
            style={[headerSurface, barInset]}
            // `headerSurface` draws the band. A container of `AppBar`'s own
            // underneath it would put a solid colour behind the fade.
            containerColor="transparent"
            // `trailing` rather than `actions`: the toggle renders two stacked
            // faces, where `actions` builds only icon and text buttons.
            trailing={
              <Row gap="xs" align="center">
                {wide ? null : (
                  <IconButton
                    icon="map-outline"
                    variant="outlined"
                    accessibilityLabel="Open the index to sheets"
                    onPress={() => router.push('/map')}
                  />
                )}
                <LampToggle />
              </Row>
            }
          />
        }
      >
        <View style={SPLIT_ROW}>
          <View style={LIST_COLUMN}>
            <Column gap="lg">
              {/*
                Two parts, so a narrow sheet wraps between them, not inside
                a sheet number. A phone drops the sheet line: it took a line
                of its own there, and the index map carries it.
              */}
              <Row justify="space-between" wrap columnGap="lg" rowGap="xs">
                {wide ? (
                  <Typography variant="labelSmall" color={theme.colors.primary}>
                    SURVEY OF INDIA · SHEETS {sheets}
                  </Typography>
                ) : null}
                <Typography variant="labelSmall" color={theme.colors.primary}>
                  {loading
                    ? 'FETCHING PLATES…'
                    : `${visible.length} OF ${treks.length} TREKS SHOWN${sortCaption(filter.sort, here)}`}
                </Typography>
                {savedAt ? (
                  <Typography variant="labelSmall" color={theme.colors.primary}>
                    {savedCaption(savedAt)}
                  </Typography>
                ) : null}
              </Row>

              <FilterBar filter={fieldFilter} onChange={handleFilter} />
            </Column>

            {/*
              `Presence` keeps a filtered-out card mounted until its `exit`
              plays, and every child carries a key so `layout` knows a card
              moved rather than remounted.

              The two cannot wrap each other: both read only their direct
              children. `Presence` outside sees one keyless `<Stagger>` and
              renders nothing; `Stagger` outside gives the whole `<Presence>`
              delay 0 and every card lands together. So one `Stagger` per card
              carries that card's own position, with `delay` rather than
              `interval` — its position term is always 0. The cap holds the
              cascade to six cards.

              A new order deals the plates again. A sort moves almost every
              plate, some by many screens, and on `layout` they all crossed
              the page at once, over each other.
            */}
            <View
              onLayout={handleGridLayout}
              style={columns > 1 ? GRID_ROWS : GRID_COLUMN}
            >
              <Presence key={order}>
                {visible.map((trek, index) => {
                  // A grade filter can pick a route other than the usual
                  // one. The link carries it, so the detail opens on it.
                  const route = routeForFilter(trek, filter)
                  const href =
                    route === trek.routes[0]
                      ? `/trek/${trek.id}`
                      : `/trek/${trek.id}?route=${route.id}`

                  return (
                    <Stagger
                      key={trek.id}
                      interval={0}
                      delay={dealing ? Math.min(index, 6) * dealStep : 0}
                    >
                      <TrekCard
                        trek={trek}
                        route={route}
                        loading={loading}
                        href={href}
                        width={plateWidth}
                        animateLayout={focused && gridReady}
                        onExitEnd={plateLeft}
                        lit={trek.id === litId}
                        seasonMark={marks?.get(trek.id)}
                        distanceKm={
                          filter.sort === 'near' && at
                            ? baseDistanceKm(at, route)
                            : undefined
                        }
                        onHover={(hovered) =>
                          setLitId(hovered ? trek.id : null)
                        }
                      />
                    </Stagger>
                  )
                })}
              </Presence>
            </View>

            {visible.length === 0 ? (
              <Typography
                variant="bodyMedium"
                color={theme.colors.onSurfaceVariant}
              >
                No surveyed trek matches this legend.
              </Typography>
            ) : null}
          </View>

          {wide ? (
            <MapPanel
              treks={treks}
              litId={litId}
              onLight={setLitId}
              top={headerHeights.collapsed + contentStyle.padding}
              // At rest the page starts under the expanded bar, so the panel
              // must fit below that, not below the collapsed bar.
              maxHeight={
                windowHeight -
                headerHeights.expanded -
                2 * contentStyle.padding -
                MAP_PANEL_CHROME
              }
            />
          ) : null}
        </View>
      </PageScroll>
    </Layout>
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
  const theme = useTheme()

  return (
    <View style={[{ width: MAP_PANEL_WIDTH, gap: 12 }, stickyColumnStyle(top)]}>
      <Typography variant="labelSmall" color={theme.colors.primary}>
        INDEX TO SHEETS · 1:50,000
      </Typography>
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
