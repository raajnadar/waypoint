import {
  AppBar,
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
import { Platform, View } from 'react-native'
import { PageScroll, usePageScroll } from '../../src/components/pageScroll'
import {
  PAGE_FILL,
  useSheetContentStyle,
  useSheetHeaderHeights,
  useSheetHeaderSurface,
} from '../../src/components/sheetLayout'
import { PHOTO_HEIGHT } from '../../src/components/TrekCard'
import { pageMetadata, pageTitle, trekDescription } from '../../src/data/site'
import { elevationGain, gradient, position } from '../../src/data/types'
import { BUNDLED_TREKS, useTrek } from '../../src/data/useTreks'
import { fetchPhotoUrls } from '../../src/data/wikipedia'
import { useFlightProbe } from '../../src/dev/flightProbe'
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
  const contentStyle = useSheetContentStyle(20)
  const headerHeights = useSheetHeaderHeights('small')
  // This bar does not collapse, but the hook still owns which thing scrolls.
  const scroll = usePageScroll()
  const headerSurface = useSheetHeaderSurface(scroll.scrollY)
  const probe = useFlightProbe()
  if (probe.variant === 'empty') return <View style={PAGE_FILL} />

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
              style={headerSurface}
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
  const extract = trek.enrichment?.extract
  const at = position(trek)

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

  return (
    <Layout edges={['top', 'bottom']} style={PAGE_FILL}>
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
            style={headerSurface}
            containerColor="transparent"
          />
        }
      >
        {/*
          The hero holds its box while the fetch is in flight, so the stat
          block does not jump down when the photo lands. The pulse stays on
          here: one skeleton cannot compete with itself.
        */}
        {photo && probe.variant !== 'no-hero' ? (
          <Motion.Image
            {...heroMotion}
            source={{ uri: photo }}
            resizeMode="cover"
            style={{
              width: '100%',
              height: PHOTO_HEIGHT,
              borderWidth: 1,
              borderColor: theme.colors.outline,
            }}
            accessibilityIgnoresInvertColors
          />
        ) : loading ? (
          <Skeleton width="100%" height={PHOTO_HEIGHT} shape="rectangle" />
        ) : null}

        {/*
          `Stagger` gives each block its own delay, in reading order. The first
          block waits for the hero to cover most of its flight.
        */}
        {probe.variant !== 'no-content' ? (
        <Stagger interval={RISE_INTERVAL} delay={RISE_DELAY}>
          <Rise>
            <Column gap="xs">
              <Typography variant="labelSmall" color={theme.colors.primary}>
                {trek.sheet.toUpperCase()} · {trek.district.toUpperCase()}
              </Typography>
              <Typography variant="bodyLarge">{trek.subtitle}</Typography>
            </Column>
          </Rise>

          <Rise>
            <Divider />
          </Rise>

          <Rise>
            <Column gap="md">
              <Row gap="lg" wrap>
                <Field label="HEIGHT" value={`${trek.elevationM} m`} />
                <Field label="GAIN" value={`${elevationGain(trek)} m`} />
                <Field
                  label="GRADIENT"
                  value={`${gradient(trek).toFixed(1)}%`}
                />
              </Row>
              <Row gap="lg" wrap>
                <Field label="DISTANCE" value={`${trek.distanceKm} km`} />
                <Field label="ASCENT" value={`${trek.ascentHours} h`} />
                <Field label="WATER" value={`${trek.waterPoints} points`} />
              </Row>
              <Row gap="lg" wrap>
                <Field label="BASE" value={trek.baseVillage} />
                <Field label="GRADE" value={trek.difficulty} />
                <Field label="SEASON" value={trek.season.join(', ')} />
              </Row>

              {at ? (
                <Field
                  label="GRID REFERENCE"
                  value={`${at.lat.toFixed(4)}° N  ${at.lon.toFixed(4)}° E`}
                />
              ) : null}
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
            <Typography
              variant="bodySmall"
              color={theme.colors.onSurfaceVariant}
            >
              {trek.note}
            </Typography>
          </Rise>
        </Stagger>
        ) : null}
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
