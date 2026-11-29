import {
  AppBar,
  Card,
  Column,
  Divider,
  Layout,
  Row,
  Skeleton,
  Typography,
} from '@rootnative/components'
import { useTheme } from '@rootnative/core'
import { Motion, Stagger } from '@rootnative/inertia'
import { router, useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import type { GenerateMetadataFunction } from 'expo-server'
import type { ReactNode } from 'react'
import { Platform, View, type ViewStyle } from 'react-native'
import { PageScroll, usePageScroll } from '../../src/components/pageScroll'
import {
  MAIN_COLUMN,
  PAGE_FILL,
  SPLIT_ROW,
  stickyColumnStyle,
  useSheetBarInset,
  useSheetContentStyle,
  useSheetHeaderHeights,
  useSheetHeaderSurface,
  useWideSheet,
} from '../../src/components/sheetLayout'
import { PHOTO_HEIGHT } from '../../src/components/TrekCard'
import { pageMetadata, pageTitle, trekDescription } from '../../src/data/site'
import {
  elevationGain,
  gradient,
  position,
  type EnrichedTrek,
} from '../../src/data/types'
import { BUNDLED_TREKS, useTrek } from '../../src/data/useTreks'
import { fetchPhotoUrls } from '../../src/data/wikipedia'
import { SURFACE_ALPHA, withAlpha } from '../../src/theme/color'
import { hero, plate } from '../../src/theme/motion'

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
  if (!trek) return null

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
  const theme = useTheme()
  const { id, via } = useLocalSearchParams<{ id: string; via?: string }>()
  const { trek, loading } = useTrek(id)
  const wide = useWideSheet()
  const contentStyle = useSheetContentStyle(20, DETAIL_MAX_WIDTH)
  const barInset = useSheetBarInset(contentStyle)
  const headerHeights = useSheetHeaderHeights('small')
  // This bar does not collapse, but the hook still owns which thing scrolls.
  const scroll = usePageScroll()
  const headerSurface = useSheetHeaderSurface(scroll.scrollY)

  // The list is local data, so a miss means a bad id rather than a slow
  // network. Enrichment is still in flight on a cold deep link.
  if (!trek) {
    return (
      <Layout edges={['top']} style={PAGE_FILL}>
        <Head>
          <title>{pageTitle('Off the sheet')}</title>
        </Head>
        <PageScroll
          scroll={scroll}
          contentStyle={contentStyle}
          headerHeights={headerHeights}
          header={
            <AppBar
              title="Off the sheet"
              canGoBack
              onBackPress={router.back}
              style={[headerSurface, barInset]}
              containerColor="transparent"
            />
          }
        >
          <Typography
            variant="bodyMedium"
            color={theme.colors.onSurfaceVariant}
          >
            {loading ? 'Locating the plate…' : 'No route carries this number.'}
          </Typography>
        </PageScroll>
      </Layout>
    )
  }

  const photo = trek.enrichment?.imageUrl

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
    ? { aspectRatio: WIDE_HERO_RATIO }
    : { height: PHOTO_HEIGHT }

  // The hero holds its box while the fetch is in flight, so the stat block
  // does not jump down when the photo lands. The pulse stays on here: one
  // skeleton cannot compete with itself.
  const heroImage =
    photo ? (
      <Motion.Image
        {...heroMotion}
        source={{ uri: photo }}
        resizeMode="cover"
        style={{
          width: '100%',
          ...heroSize,
          borderWidth: 1,
          borderColor: theme.colors.outline,
        }}
        accessibilityIgnoresInvertColors
      />
    ) : loading ? (
      <View style={{ width: '100%', ...heroSize }}>
        <Skeleton width="100%" height="100%" shape="rectangle" />
      </View>
    ) : null

  return (
    <Layout edges={['top']} style={PAGE_FILL}>
      <Head>
        <title>{pageTitle(trek.name)}</title>
      </Head>
      <PageScroll
        scroll={scroll}
        contentStyle={contentStyle}
        headerHeights={headerHeights}
        backdropDelay={BACKDROP_DELAY}
        header={
          <AppBar
            title={trek.name}
            canGoBack
            onBackPress={router.back}
            style={[headerSurface, barInset]}
            containerColor="transparent"
          />
        }
      >
        {wide ? (
          <WideBody
            trek={trek}
            hero={heroImage}
            stickyTop={headerHeights.collapsed + contentStyle.padding}
          />
        ) : (
          <>
            {heroImage}
            <CompactBody trek={trek} />
          </>
        )}
      </PageScroll>
    </Layout>
  )
}

/**
 * How long the contour sheet waits on native, in ms. Its mount and first draw
 * block the main thread, and the FLIP clock runs through any block, so the
 * photo skips the frames of its flight. Web has no FLIP, so it does not wait.
 */
const BACKDROP_DELAY = Platform.OS === 'web' ? 0 : hero.duration

/** The column cap from `expanded` up, where the facts sit beside the text. */
const DETAIL_MAX_WIDTH = 1200

/** Width over height of the hero on a wide window. */
const WIDE_HERO_RATIO = 3 / 2

const FACT_PANEL_WIDTH = 360

const FACTS_PER_ROW = 3

const READING_COLUMN: ViewStyle = { ...MAIN_COLUMN, gap: 20 }

const FACT_GRID: ViewStyle = {
  flexDirection: 'row',
  flexWrap: 'wrap',
  rowGap: 16,
}

const FACT_CELL: ViewStyle = { width: '50%', paddingEnd: 12 }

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

/** The phone layout: one column, in reading order. */
function CompactBody({ trek }: { trek: EnrichedTrek }) {
  const extract = trek.enrichment?.extract
  const rows = chunk(facts(trek), FACTS_PER_ROW)

  // `Stagger` gives each block its own delay, in reading order. The first
  // block waits for the hero to cover most of its flight.
  return (
    <Stagger interval={RISE_INTERVAL} delay={RISE_DELAY}>
      <Rise>
        <SheetHeading trek={trek} />
      </Rise>

      <Rise>
        <Divider />
      </Rise>

      <Rise>
        <Column gap="md">
          {rows.map((row) => (
            <Row key={row[0].label} gap="lg" wrap>
              {row.map((fact) => (
                <Field key={fact.label} {...fact} />
              ))}
            </Row>
          ))}

          <GridReference trek={trek} />
        </Column>
      </Rise>

      <Rise>
        <Divider />
      </Rise>

      {extract ? (
        <Rise>
          <Typography variant="bodyMedium">{extract}</Typography>
        </Rise>
      ) : null}

      <Rise>
        <Note trek={trek} />
      </Rise>
    </Stagger>
  )
}

interface WideBodyProps {
  trek: EnrichedTrek
  hero: ReactNode
  /** Where the fact panel sticks, from the top of the window. */
  stickyTop: number
}

/**
 * The wide layout: the photo and the text on the left, and the facts in a
 * panel on the right that stays in view. The panel rises first, because the
 * facts are what a reader compares between routes.
 */
function WideBody({ trek, hero, stickyTop }: WideBodyProps) {
  const extract = trek.enrichment?.extract

  return (
    <View style={SPLIT_ROW}>
      <View style={READING_COLUMN}>
        {hero}
        <Stagger interval={RISE_INTERVAL} delay={RISE_DELAY + RISE_INTERVAL}>
          {extract ? (
            <Rise>
              <Typography variant="bodyLarge">{extract}</Typography>
            </Rise>
          ) : null}

          <Rise>
            <Note trek={trek} />
          </Rise>
        </Stagger>
      </View>

      <View
        style={[{ width: FACT_PANEL_WIDTH }, stickyColumnStyle(stickyTop)]}
      >
        <Stagger interval={0} delay={RISE_DELAY}>
          <Rise>
            <FactPanel trek={trek} />
          </Rise>
        </Stagger>
      </View>
    </View>
  )
}

/** The facts on a plate of their own, the same as a gallery plate. */
function FactPanel({ trek }: { trek: EnrichedTrek }) {
  const theme = useTheme()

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
        <Column gap="md">
          <SheetHeading trek={trek} />
          <Divider />
          <View style={FACT_GRID}>
            {facts(trek).map((fact) => (
              <View key={fact.label} style={FACT_CELL}>
                <Field {...fact} />
              </View>
            ))}
          </View>
          <GridReference trek={trek} />
        </Column>
      </Card.Content>
    </Card>
  )
}

function SheetHeading({ trek }: { trek: EnrichedTrek }) {
  const theme = useTheme()

  return (
    <Column gap="xs">
      <Typography variant="labelSmall" color={theme.colors.primary}>
        {trek.sheet.toUpperCase()} · {trek.district.toUpperCase()}
      </Typography>
      <Typography variant="bodyLarge">{trek.subtitle}</Typography>
    </Column>
  )
}

function GridReference({ trek }: { trek: EnrichedTrek }) {
  const at = position(trek)
  if (!at) return null

  return (
    <Field
      label="GRID REFERENCE"
      value={`${at.lat.toFixed(4)}° N  ${at.lon.toFixed(4)}° E`}
    />
  )
}

function Note({ trek }: { trek: EnrichedTrek }) {
  const theme = useTheme()

  return (
    <Typography variant="bodySmall" color={theme.colors.onSurfaceVariant}>
      {trek.note}
    </Typography>
  )
}

interface Fact {
  label: string
  value: string
}

function facts(trek: EnrichedTrek): Fact[] {
  return [
    { label: 'HEIGHT', value: `${trek.elevationM} m` },
    { label: 'GAIN', value: `${elevationGain(trek)} m` },
    { label: 'GRADIENT', value: `${gradient(trek).toFixed(1)}%` },
    { label: 'DISTANCE', value: `${trek.distanceKm} km` },
    { label: 'ASCENT', value: `${trek.ascentHours} h` },
    { label: 'WATER', value: `${trek.waterPoints} points` },
    { label: 'BASE', value: trek.baseVillage },
    { label: 'GRADE', value: trek.difficulty },
    { label: 'SEASON', value: trek.season.join(', ') },
  ]
}

function chunk<T>(items: T[], size: number) {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  )
}

function Field({ label, value }: { label: string; value: string }) {
  const theme = useTheme()

  return (
    <Column>
      <Typography variant="labelSmall" color={theme.colors.onSurfaceVariant}>
        {label}
      </Typography>
      <Typography variant="labelLarge">{value}</Typography>
    </Column>
  )
}
