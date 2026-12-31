import { useTheme } from '@rootnative/core'
import { Motion, Stagger } from '@rootnative/inertia'
import {
  AppBar,
  Card,
  Column,
  Divider,
  Layout,
  Row,
  Skeleton,
  Typography,
} from '@rootnative/material3'
import { Icon } from '@rootnative/material3/icon'
import type { MaterialTheme } from '@rootnative/material3/theme'
import { router, useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import type { GenerateMetadataFunction } from 'expo-server'
import { useState, type ReactNode } from 'react'
import { Pressable, View, type ViewStyle } from 'react-native'
import { MapsLink, ShareButton } from '../../src/components/FieldKit'
import { Forecast } from '../../src/components/Forecast'
import { GettingThere } from '../../src/components/GettingThere'
import { goBack } from '../../src/components/goBack'
import { GradePill } from '../../src/components/GradeMark'
import { LocationButton } from '../../src/components/LocationButton'
import { ModalProbe } from '../../src/components/ModalProbe'
import { NotConfirmed } from '../../src/components/NotConfirmed'
import { PageScroll, usePageScroll } from '../../src/components/pageScroll'
import { ReportButton, ReportProvider } from '../../src/components/ReportButton'
import {
  SettingsMenu,
  SettingsMenuHost,
} from '../../src/components/SettingsMenu'
import { sheetName } from '../../src/components/SheetIndex'
import {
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
} from '../../src/components/sheetLayout'
import { FactField, STAT_ICON, type Fact } from '../../src/components/Stat'
import { FeatureTag, PHOTO_HEIGHT } from '../../src/components/TrekCard'
import { useHydrated } from '../../src/components/useHydrated'
import {
  notFoundMetadata,
  pageMetadata,
  pageTitle,
  trekDescription,
  trekUrl,
} from '../../src/data/site'
import {
  clockTime,
  dayBudget,
  dayLabel,
  daylightPlan,
} from '../../src/data/daylight'
import { useDetailLevel } from '../../src/data/detail'
import { distanceKm, useHere } from '../../src/data/here'
import { CAN_REPORT } from '../../src/data/reports'
import {
  capitalise,
  elevationGain,
  formatHours,
  gradient,
  position,
  routeById,
  trailFeatures,
  WATER_LABEL,
  type EnrichedTrek,
  type Route,
} from '../../src/data/types'
import { BUNDLED_TREKS, useTrek } from '../../src/data/useTreks'
import { fetchPhotoUrls } from '../../src/data/wikipedia'
import { SURFACE_ALPHA, withAlpha } from '../../src/theme/color'
import { useCaution } from '../../src/theme/mode'
import { plate } from '../../src/theme/motion'

const NOT_FOUND_TITLE = 'Trek not found'

/**
 * One HTML file per trek. Without it, GitHub Pages has no file for
 * `/trek/<id>` and answers a direct load with its 404 page.
 */
export function generateStaticParams() {
  return BUNDLED_TREKS.map((trek) => ({ id: trek.id }))
}

/**
 * The export renders every trek page, and each one wants its photo. One
 * request serves them all, because Wikimedia answers 429 to several at once.
 */
let previewPhotos: Promise<Record<string, string>> | undefined

export const generateMetadata: GenerateMetadataFunction = async (
  _request,
  { id },
) => {
  const trek = BUNDLED_TREKS.find((entry) => entry.id === id)
  // The export also renders `[id]` itself, as the template of the route.
  if (!trek) return notFoundMetadata(NOT_FOUND_TITLE)

  previewPhotos ??= fetchPhotoUrls(
    BUNDLED_TREKS.map((entry) => entry.wikiTitle),
  )

  return pageMetadata({
    name: trek.name,
    description: trekDescription(trek),
    path: `/trek/${trek.id}`,
    image: (await previewPhotos)[trek.wikiTitle],
  })
}

/**
 * One route, opened out to the full sheet.
 *
 * The hero carries the same `layoutId` as the photo on the list card, so
 * Inertia FLIPs between the two. The gallery stays mounted under this screen,
 * so the card stays a valid source for as long as the detail is open. A source
 * and target in different coordinate spaces skip the animation, so the hero
 * sits in normal page flow.
 *
 * Everything under the hero rises in after it, in reading order — see `Rise`.
 */
export default function TrekDetailScreen() {
  const theme = useTheme<MaterialTheme>()
  const {
    id,
    via,
    route: routeId,
  } = useLocalSearchParams<{ id: string; via?: string; route?: string }>()
  const { trek, loading } = useTrek(id)
  // The static export renders the usual route, so the query waits for
  // hydration, the same as the gallery filter.
  const hydrated = useHydrated()
  const wide = useWideSheet()
  const contentStyle = useSheetContentStyle(PLATE_GAP, DETAIL_MAX_WIDTH)
  const barInset = useSheetBarInset(contentStyle, { leading: true })
  const headerHeights = useSheetHeaderHeights('small')
  // This bar does not collapse, but the hook still owns which thing scrolls.
  const scroll = usePageScroll()
  const headerSurface = useSheetHeaderSurface(scroll.scrollY)

  // The list is local data, so a miss means a bad id rather than a slow
  // network. Enrichment is still in flight on a cold deep link.
  if (!trek) {
    return (
      <Layout immersive style={PAGE_FILL}>
        <Head>
          <title>{pageTitle(NOT_FOUND_TITLE)}</title>
        </Head>
        <PageScroll
          scroll={scroll}
          contentStyle={contentStyle}
          headerHeights={headerHeights}
          header={
            <AppBar
              insetTop
              title={NOT_FOUND_TITLE}
              canGoBack
              onBackPress={goBack}
              style={[headerSurface, barInset]}
              containerColor="transparent"
            />
          }
        >
          <Typography
            variant="bodyMedium"
            color={theme.colors.onSurfaceVariant}
          >
            {loading ? 'Loading the trek…' : "This trek isn't in the list."}
          </Typography>
        </PageScroll>
        <ModalProbe />
      </Layout>
    )
  }

  const photo = trek.enrichment?.imageUrl
  const route = routeById(trek, hydrated ? routeId : undefined)
  const usualRouteId = trek.routes[0].id

  // `setParams` replaces the history entry, so Back leaves the trek rather
  // than stepping back through each route the reader picked. The usual route
  // keeps the plain URL.
  function selectRoute(next: string) {
    router.setParams({ route: next === usualRouteId ? undefined : next })
  }

  // From the index map, the gallery is still mounted under the map on native,
  // so its plate is a live FLIP source. The photo would fly out from a card
  // the reader cannot see. It fades in place instead.
  const heroMotion =
    via === 'map'
      ? ({
          initial: { opacity: 0 },
          animate: { opacity: 1 },
          transition: 'fold',
        } as const)
      : ({ layoutId: `trek-photo-${trek.id}`, transition: 'hero' } as const)

  // On a wide window the photo leads the page, so it takes a photo's own
  // proportions. A phone keeps the plate's height, so the FLIP from the plate
  // stays a pure move.
  const heroSize = wide
    ? { height: WIDE_HERO_HEIGHT }
    : { height: PHOTO_HEIGHT }

  // The hero holds its box while the fetch is in flight, so the stat block
  // does not jump down when the photo lands. The pulse stays on here: one
  // skeleton cannot compete with itself.
  const heroImage = photo ? (
    <Motion.Image
      {...heroMotion}
      source={{ uri: photo }}
      resizeMode="cover"
      style={{
        width: '100%',
        ...heroSize,
        borderWidth: 1,
        borderColor: theme.colors.outline,
        borderRadius: theme.shape.cornerMedium,
      }}
      accessibilityIgnoresInvertColors
    />
  ) : loading ? (
    <View style={{ width: '100%', ...heroSize }}>
      <Skeleton width="100%" height="100%" shape="rectangle" />
    </View>
  ) : null

  return (
    <Layout immersive style={PAGE_FILL}>
      <Head>
        <title>{pageTitle(trek.name)}</title>
      </Head>
      <SettingsMenuHost>
        <PageScroll
          scroll={scroll}
          contentStyle={contentStyle}
          headerHeights={headerHeights}
          header={
            <AppBar
              insetTop
              title={trek.name}
              canGoBack
              onBackPress={goBack}
              style={[headerSurface, barInset]}
              containerColor="transparent"
              trailing={
                <Row gap="xs" align="center">
                  <LocationButton />
                  <ShareButton
                    title={trek.name}
                    message={trekDescription(trek, route)}
                    url={trekUrl(trek, route)}
                  />
                  <SettingsMenu />
                </Row>
              }
            />
          }
        >
          <ReportProvider trek={trek} route={route}>
            {wide ? (
              <WideBody
                trek={trek}
                route={route}
                onRoute={selectRoute}
                hero={heroImage}
                stickyTop={headerHeights.collapsed + contentStyle.padding}
              />
            ) : (
              <>
                {heroImage}
                <CompactBody trek={trek} route={route} onRoute={selectRoute} />
              </>
            )}
          </ReportProvider>
        </PageScroll>
      </SettingsMenuHost>
      <ModalProbe />
    </Layout>
  )
}

/** The column cap from `expanded` up, where the facts sit beside the text. */
const DETAIL_MAX_WIDTH = 1200

/** The height of the hero on a wide window, in points. */
const WIDE_HERO_HEIGHT = 300

const FACT_PANEL_WIDTH = 360

const READING_COLUMN: ViewStyle = { ...MAIN_COLUMN, gap: PLATE_GAP }

const FACT_GRID: ViewStyle = {
  flexDirection: 'row',
  flexWrap: 'wrap',
  rowGap: 16,
}

const FACT_CELL: ViewStyle = { width: '50%', paddingEnd: 12 }

const ROUTE_TRACK: ViewStyle = {
  flexDirection: 'row',
  flexWrap: 'wrap',
  gap: 3,
  padding: 3,
  borderRadius: 10,
}

/** `flexBasis`: three routes wrap to a second row on a phone. */
const ROUTE_PART: ViewStyle = {
  flexGrow: 1,
  flexBasis: 120,
  minHeight: 44,
  paddingHorizontal: 8,
  paddingVertical: 6,
  borderRadius: 8,
  alignItems: 'center',
  justifyContent: 'center',
}

const FEATURE_ROW: ViewStyle = {
  flexDirection: 'row',
  flexWrap: 'wrap',
  gap: 6,
}

/** Delay before the first block rises, in ms. */
const RISE_DELAY = 160

/** Gap between two blocks, in ms. Short, so the page reads as one movement. */
const RISE_INTERVAL = 40

/**
 * One block of the page, rising into place on mount on the `plate` spring.
 *
 * On mount, not on scroll: a block that waits for the viewport arrives at a
 * time the reader cannot predict, and a block that is half on screen fades in
 * late behind the ones above it.
 */
function Rise({ children }: { children: ReactNode }) {
  return (
    <Motion.View
      initial={{ opacity: 0, translateY: 12 }}
      animate={{ opacity: 1, translateY: 0 }}
      transition={{
        opacity: { type: 'timing', duration: 220 },
        translateY: plate,
      }}
    >
      {children}
    </Motion.View>
  )
}

interface BodyProps {
  trek: EnrichedTrek
  /** The route whose figures the page shows. */
  route: Route
  onRoute: (id: string) => void
}

/** The phone layout: one column, in reading order. */
function CompactBody({ trek, route, onRoute }: BodyProps) {
  const extract = trek.enrichment?.extract
  const full = useDetailLevel() === 'full'

  // `Stagger` gives each block its own delay, in reading order. The first
  // block waits for the hero to cover most of its flight.
  return (
    <Stagger interval={RISE_INTERVAL} delay={RISE_DELAY}>
      <Rise>
        <Plate>
          <SheetHeading trek={trek} route={route} />
          <RoutePicker trek={trek} route={route} onRoute={onRoute} />
          <FactGrid trek={trek} route={route} />
          <TrailFeatures trek={trek} />
          <RouteNote route={route} />
          <Divider />
          <Daylight trek={trek} route={route} />
          {full ? <GridReference trek={trek} /> : null}
          <BaseInMaps route={route} />
        </Plate>
      </Rise>

      <Rise>
        <Plate>
          <Forecast trek={trek} />
        </Plate>
      </Rise>

      {route.transit ? (
        <Rise>
          <Plate>
            <GettingThere
              baseVillage={route.baseVillage}
              transit={route.transit}
            />
          </Plate>
        </Rise>
      ) : null}

      <Rise>
        <Plate>
          <SectionTitle>About</SectionTitle>
          {extract ? (
            <Typography variant="bodyMedium">{extract}</Typography>
          ) : null}
          <Note trek={trek} />
        </Plate>
      </Rise>

      {CAN_REPORT ? (
        <Rise>
          <ReportButton />
        </Rise>
      ) : null}
    </Stagger>
  )
}

interface WideBodyProps extends BodyProps {
  hero: ReactNode
  /** Where the fact panel sticks, from the top of the window. */
  stickyTop: number
}

/**
 * The wide layout: the photo and the text on the left, and the facts in a
 * panel on the right that stays in view. The panel rises first, because the
 * facts are what a reader compares between routes.
 *
 * The daylight plan, the forecast and the way in sit under the photo, not in
 * the panel.
 * In the panel the daylight plan makes a trek with a route switch taller
 * than a 700pt window, and the sticky panel then hides its last rows.
 */
function WideBody({ trek, route, onRoute, hero, stickyTop }: WideBodyProps) {
  const extract = trek.enrichment?.extract

  return (
    <View style={SPLIT_ROW}>
      <View style={READING_COLUMN}>
        {hero}
        <Stagger interval={RISE_INTERVAL} delay={RISE_DELAY + RISE_INTERVAL}>
          <Rise>
            <Plate>
              <Daylight trek={trek} route={route} />
            </Plate>
          </Rise>

          <Rise>
            <Plate>
              <Forecast trek={trek} />
            </Plate>
          </Rise>

          {route.transit ? (
            <Rise>
              <Plate>
                <GettingThere
                  baseVillage={route.baseVillage}
                  transit={route.transit}
                />
              </Plate>
            </Rise>
          ) : null}

          <Rise>
            <Plate>
              <SectionTitle>About</SectionTitle>
              {extract ? (
                <Typography variant="bodyLarge">{extract}</Typography>
              ) : null}
              <Note trek={trek} />
            </Plate>
          </Rise>

          {CAN_REPORT ? (
            <Rise>
              <ReportButton />
            </Rise>
          ) : null}
        </Stagger>
      </View>

      <View style={[{ width: FACT_PANEL_WIDTH }, stickyColumnStyle(stickyTop)]}>
        <Stagger interval={0} delay={RISE_DELAY}>
          <Rise>
            <FactPanel trek={trek} route={route} onRoute={onRoute} />
          </Rise>
        </Stagger>
      </View>
    </View>
  )
}

/**
 * A plate for text, the same as a gallery plate. Text straight on the sheet
 * is hard to read where a contour crosses it.
 */
function Plate({ children }: { children: ReactNode }) {
  const theme = useTheme<MaterialTheme>()

  return (
    <Card
      variant="elevated"
      containerColor={withAlpha(
        theme.colors.surfaceContainerLow,
        SURFACE_ALPHA,
      )}
      style={{ borderWidth: 1, borderColor: theme.colors.outline }}
    >
      <Card.Content>
        <Column gap="md">{children}</Column>
      </Card.Content>
    </Card>
  )
}

function FactPanel({ trek, route, onRoute }: BodyProps) {
  const full = useDetailLevel() === 'full'

  return (
    <Plate>
      <SheetHeading trek={trek} route={route} />
      <RoutePicker trek={trek} route={route} onRoute={onRoute} />
      <FactGrid trek={trek} route={route} />
      <TrailFeatures trek={trek} />
      <RouteNote route={route} />
      {full ? <GridReference trek={trek} /> : null}
      <BaseInMaps route={route} />
    </Plate>
  )
}

function SheetHeading({ trek, route }: { trek: EnrichedTrek; route: Route }) {
  const theme = useTheme<MaterialTheme>()
  const full = useDetailLevel() === 'full'

  return (
    <Column gap="xs">
      <Row justify="space-between" align="center" gap="sm">
        <Typography
          variant="labelSmall"
          color={theme.colors.onSurfaceVariant}
          style={{ flexShrink: 1 }}
        >
          {trek.district} · {trek.nameMr}
          {full ? ` · Sheet ${sheetName(trek.lat, trek.lon)}` : ''}
        </Typography>
        <GradePill grade={route.difficulty} />
      </Row>
      <Typography variant="bodyLarge">{trek.subtitle}</Typography>
      <NotConfirmed field="grade">Grade not confirmed</NotConfirmed>
    </Column>
  )
}

/** The heading of one block of the page. */
function SectionTitle({ children }: { children: string }) {
  return (
    <Typography variant="titleMedium" level={2}>
      {children}
    </Typography>
  )
}

function FactGrid({ trek, route }: { trek: EnrichedTrek; route: Route }) {
  const full = useDetailLevel() === 'full'

  return (
    <View style={FACT_GRID}>
      {facts(trek, route, full).map((fact) => (
        <View key={fact.label} style={FACT_CELL}>
          <FactField {...fact} />
        </View>
      ))}
    </View>
  )
}

/** What the reader meets on the trail, the hardest first. */
function TrailFeatures({ trek }: { trek: EnrichedTrek }) {
  const theme = useTheme<MaterialTheme>()
  const features = trailFeatures(trek)
  if (features.length === 0) return null

  return (
    <Column gap="sm">
      <Typography variant="labelSmall" color={theme.colors.onSurfaceVariant}>
        On the trail
      </Typography>
      <View style={FEATURE_ROW}>
        {features.map((feature) => (
          <FeatureTag key={feature}>{feature}</FeatureTag>
        ))}
      </View>
    </Column>
  )
}

/**
 * A switch with one part for each way up, when a trek has more than one. A
 * press on the selected part keeps it: a trek always shows one route.
 */
function RoutePicker({ trek, route, onRoute }: BodyProps) {
  const theme = useTheme<MaterialTheme>()
  if (trek.routes.length < 2) return null

  return (
    <Column gap="sm">
      <Typography variant="labelSmall" color={theme.colors.onSurfaceVariant}>
        Route
      </Typography>
      <View
        role="radiogroup"
        aria-label="Route"
        style={[ROUTE_TRACK, { backgroundColor: theme.colors.surfaceVariant }]}
      >
        {trek.routes.map((entry) => {
          const selected = entry.id === route.id

          return (
            <Pressable
              key={entry.id}
              role="radio"
              aria-checked={selected}
              onPress={() => onRoute(entry.id)}
              style={[
                ROUTE_PART,
                selected
                  ? {
                      backgroundColor: theme.colors.surfaceContainerLowest,
                      ...theme.elevation.level1,
                    }
                  : null,
              ]}
            >
              <Typography
                variant={selected ? 'labelLargeEmphasized' : 'labelLarge'}
                color={
                  selected
                    ? theme.colors.onSurface
                    : theme.colors.onSurfaceVariant
                }
                style={{ textAlign: 'center' }}
              >
                {entry.name}
              </Typography>
            </Pressable>
          )
        })}
      </View>
    </Column>
  )
}

/**
 * The note of a route is mostly about safety: ladders, wet rock, water that
 * isn't safe to drink. So it gets a box and a sign, apart from the text.
 */
function RouteNote({ route }: { route: Route }) {
  const caution = useCaution()
  if (!route.note) return null

  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 10,
        padding: 12,
        borderRadius: 10,
        backgroundColor: caution.container,
      }}
    >
      <Icon source="alert-outline" size={20} color={caution.text} />
      <Typography variant="bodyMedium" color={caution.text} style={{ flex: 1 }}>
        {route.note}
      </Typography>
    </View>
  )
}

/**
 * Sunrise, sunset and the latest start for the route, today in India. The
 * export can't know the date of the visit, so the times wait for hydration.
 * The block keeps its size, so the page doesn't move when they show.
 *
 * The `simple` level shows only the latest start, and says why in one line.
 */
function Daylight({ trek, route }: { trek: EnrichedTrek; route: Route }) {
  const theme = useTheme<MaterialTheme>()
  const hydrated = useHydrated()
  const full = useDetailLevel() === 'full'
  const [today] = useState(() => new Date())
  const plan = hydrated ? daylightPlan(trek, route, today) : undefined
  const budget = dayBudget(route)
  const hours = (value: number) => formatHours([value, value])
  const time = (value: Date | undefined) => (value ? clockTime(value) : UNKNOWN)

  const parts = `${hours(budget.ascentHours)} up, about ${hours(budget.descentHours)} down, and ${hours(budget.spareHours)} to spare before sunset`
  const rule =
    plan?.fitsInDaylight === false
      ? `No start in daylight allows ${parts}.`
      : `This start allows ${parts}.`

  if (!full) {
    return (
      <Column gap="sm">
        <FactField
          icon={STAT_ICON.start}
          label={
            plan ? `Today, ${dayLabel(today)} · start by` : 'Today · start by'
          }
          value={plan?.fitsInDaylight ? clockTime(plan.startBy) : UNKNOWN}
        />
        <Typography variant="bodySmall" color={theme.colors.onSurfaceVariant}>
          {plan?.fitsInDaylight === false
            ? `The day is too short for this route. The sun sets at ${time(plan.sunset)}.`
            : `A later start gets you down after sunset${plan ? `, at ${time(plan.sunset)}` : ''}.`}
        </Typography>
      </Column>
    )
  }

  return (
    <Column gap="sm">
      <SectionTitle>
        {plan
          ? `Daylight today, ${dayLabel(today)} (IST)`
          : 'Daylight today (IST)'}
      </SectionTitle>
      <Row gap="xl" wrap>
        <FactField label="Sunrise" value={time(plan?.sunrise)} />
        <FactField label="Sunset" value={time(plan?.sunset)} />
        <FactField
          icon={STAT_ICON.start}
          label="Start by"
          value={plan?.fitsInDaylight ? clockTime(plan.startBy) : UNKNOWN}
        />
      </Row>
      <Typography variant="bodySmall" color={theme.colors.onSurfaceVariant}>
        {rule}
      </Typography>
    </Column>
  )
}

function GridReference({ trek }: { trek: EnrichedTrek }) {
  const at = position(trek)
  if (!at) return null

  return (
    <FactField
      label="Position"
      value={`${at.lat.toFixed(4)}° N  ${at.lon.toFixed(4)}° E`}
      note={<NotConfirmed field="position" />}
    />
  )
}

/**
 * The pin is the base village, not the summit: the reader drives to the
 * base, and the route switch changes it. When the app knows the reader's
 * position, the button gives a route, and a line gives the distance. A
 * place the reader chose is the start of the route: they may not be there.
 */
function BaseInMaps({ route }: { route: Route }) {
  const theme = useTheme<MaterialTheme>()
  const here = useHere()
  const place = {
    lat: route.baseLat,
    lon: route.baseLon,
    label: route.baseVillage,
  }

  if (here.status !== 'found') {
    return (
      <MapsLink place={place}>{`Open ${route.baseVillage} in Maps`}</MapsLink>
    )
  }

  // Under 0.5 km rounds to "0 km", which looks like a fault.
  const km = Math.max(1, Math.round(distanceKm(here.at, place)))

  return (
    <Column gap="sm">
      <Typography variant="bodySmall" color={theme.colors.onSurfaceVariant}>
        {`${route.baseVillage} is ${km} km from ${here.place ?? 'you'} in a straight line.`}
      </Typography>
      <MapsLink
        place={place}
        directions
        start={here.place ? here.at : undefined}
      >
        {`Directions to ${route.baseVillage}`}
      </MapsLink>
    </Column>
  )
}

function Note({ trek }: { trek: EnrichedTrek }) {
  const theme = useTheme<MaterialTheme>()

  return (
    <Typography variant="bodySmall" color={theme.colors.onSurfaceVariant}>
      {trek.note}
    </Typography>
  )
}

/** Shown for a figure that no source gives. */
const UNKNOWN = '—'

/** `unknown` is the value when no source gives the distance. */
function distanceFact({ distanceKm }: Route, unknown: string): Fact {
  const missing = distanceKm === undefined

  return {
    label: 'Distance',
    note: <NotConfirmed field="distance" missing={missing} />,
    value: missing ? unknown : `${distanceKm} km`,
    icon: STAT_ICON.distance,
  }
}

function seasons(trek: EnrichedTrek) {
  return capitalise(trek.season.join(', '))
}

/**
 * The `simple` level uses plain words, also for a distance that no source
 * gives. A `—` there looks like a fault to a reader who doesn't know the data.
 * The grade isn't here: the heading shows it.
 */
function plainFacts(trek: EnrichedTrek, route: Route): Fact[] {
  return [
    {
      label: 'Time up',
      note: <NotConfirmed field="time" />,
      value: formatHours(route.ascentHours),
      icon: STAT_ICON.time,
    },
    distanceFact(route, 'Not known'),
    {
      label: 'Height gain',
      value: `${elevationGain(trek, route)} m`,
      icon: STAT_ICON.gain,
    },
    {
      label: 'Summit height',
      note: <NotConfirmed field="height" />,
      value: `${trek.elevationM} m`,
      icon: STAT_ICON.height,
    },
    {
      label: 'Water on the trail',
      note: <NotConfirmed field="water" />,
      value: WATER_LABEL[route.water],
      icon: STAT_ICON.water,
    },
    { label: 'Best season', value: seasons(trek), icon: STAT_ICON.season },
  ]
}

function facts(trek: EnrichedTrek, route: Route, full: boolean): Fact[] {
  if (!full) return plainFacts(trek, route)

  const slope = gradient(trek, route)

  return [
    {
      label: 'Time up',
      note: <NotConfirmed field="time" />,
      value: formatHours(route.ascentHours),
      icon: STAT_ICON.time,
    },
    distanceFact(route, UNKNOWN),
    {
      label: 'Height gain',
      value: `${elevationGain(trek, route)} m`,
      icon: STAT_ICON.gain,
    },
    {
      label: 'Gradient',
      value: slope === undefined ? UNKNOWN : `${slope.toFixed(1)}%`,
      icon: STAT_ICON.gradient,
    },
    {
      label: 'Summit height',
      note: <NotConfirmed field="height" />,
      value: `${trek.elevationM} m`,
      icon: STAT_ICON.height,
    },
    { label: 'Base village', value: route.baseVillage, icon: STAT_ICON.base },
    {
      label: 'Water on the trail',
      note: <NotConfirmed field="water" />,
      value: WATER_LABEL[route.water],
      icon: STAT_ICON.water,
    },
    { label: 'Best season', value: seasons(trek), icon: STAT_ICON.season },
  ]
}
