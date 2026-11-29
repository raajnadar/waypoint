import {
  Card,
  Chip,
  Column,
  Row,
  Skeleton,
  Typography,
} from '@rootnative/components'
import { useTheme } from '@rootnative/core'
import { Motion, usePresence } from '@rootnative/inertia'
import type { Href } from 'expo-router'
import type { EnrichedTrek, Route } from '../data/types'
import { elevationGain, formatHours } from '../data/types'
import { SURFACE_ALPHA, withAlpha } from '../theme/color'
import { plate } from '../theme/motion'
import { LinkPressable } from './LinkPressable'
import { sheetName } from './SheetIndex'

/**
 * One trek, as a plate pasted onto the sheet.
 *
 * On mount the plate settles onto the desk, on press it sinks, and `layout`
 * and `exit` carry the filter. The arrival, the press and the move use the
 * `plate` token. The exit rises on `FADE`, so the plates after it move
 * sooner. The stagger belongs to the `<Stagger>` in the gallery, not here.
 *
 * Press feedback is not a Material state layer. The surface itself moves,
 * which is what a printed card would do.
 */

interface TrekCardProps {
  trek: EnrichedTrek
  /** The route whose figures the plate shows. */
  route: Route
  /**
   * True until the Wikipedia fetch settles. The card cannot tell "still
   * loading" from "no photo" on its own: both are an absent `imageUrl`.
   */
  loading: boolean
  href: Href
  /** A fixed width for a grid cell. Without it the plate fills its column. */
  width?: number
  /** True while the reader points at this route's station on the map. */
  lit?: boolean
  /** Called when the pointer enters or leaves the plate. Web only. */
  onHover?: (hovered: boolean) => void
  /**
   * False to snap to a new place or size. True moves the plate there on
   * `plate`.
   */
  animateLayout?: boolean
  /**
   * Called when the exit of the plate ends, in the same update in which
   * `<Presence>` removes the plate.
   */
  onExitEnd?: () => void
}

/** Resting lift of a plate above the sheet, in points. */
const LIFT = 3

/** How far a plate rises off the sheet under the pointer, in points. */
const HOVER_RISE = 2

/**
 * The photo height on the plate and on the detail hero. One height for both,
 * so the FLIP between them is a pure move. A 160pt photo grown into a 240pt
 * hero is a scale, and a scale stretches the image on the way.
 */
export const PHOTO_HEIGHT = 200

/**
 * The plate photo is a FLIP source, never a target. A plate that a filter
 * brings back within a second of its exit would otherwise take its own old
 * rect and fly in from where it left.
 */
const SOURCE_ONLY = { type: 'no-animation' } as const

/**
 * The fade of a plate, in and out. The exit rise uses it too. `<Presence>`
 * removes a plate only when every exit key comes to rest, and the `plate`
 * spring comes to rest long after the plate fades out. On the spring, the gap
 * stayed empty for about 600ms before the plates after it moved.
 */
const FADE = { type: 'timing', duration: 200 } as const

export function TrekCard({
  trek,
  route,
  loading,
  href,
  width,
  lit = false,
  onHover,
  animateLayout = true,
  onExitEnd,
}: TrekCardProps) {
  const theme = useTheme()
  const presence = usePresence()
  const leaving = presence?.isPresent === false

  // Survey of India convention: a peak takes italic, a fort stays roman.
  const isSummit = trek.features.includes('summit')

  const photo = trek.enrichment?.imageUrl

  return (
    <LinkPressable
      href={href}
      accessibilityLabel={`${trek.name}, ${trek.subtitle}`}
      initial={{ opacity: 0, translateY: 12 }}
      animate={{ opacity: 1, translateY: 0 }}
      // A filtered-out plate rises the same 12pt it settled through, so
      // removal reads as the reverse of the deal.
      exit={{ opacity: 0, translateY: -12 }}
      // No `delay`: the `<Stagger>` around the list adds it, so a reordering
      // filter re-derives every delay instead of reading a stale `index` prop.
      transition={{
        opacity: FADE,
        translateY: leaving ? FADE : plate,
      }}
      layout={animateLayout ? 'plate' : undefined}
      onAnimationEnd={
        onExitEnd
          ? () => {
              if (leaving) onExitEnd()
            }
          : undefined
      }
      // Only the lift animates. The hard offset shadow belongs to the `<Card>`
      // below, so a `shadowOffset` key here would drive a shadow with no colour
      // to paint with. The press layer wins over the hover layer, so a
      // pressed plate sinks even under the pointer.
      gesture={{
        hovered: { translateY: -HOVER_RISE },
        pressed: { translateY: LIFT },
      }}
      // The `gesture` layer composes these with its own hover handlers.
      onHoverIn={onHover ? () => onHover(true) : undefined}
      onHoverOut={onHover ? () => onHover(false) : undefined}
      style={width === undefined ? undefined : { width }}
    >
      <Card
        variant="elevated"
        // The elevated variant's own colour, held just off solid so the sheet
        // reads through it.
        containerColor={withAlpha(
          theme.colors.surfaceContainerLow,
          SURFACE_ALPHA,
        )}
        // A hard offset shadow has almost no ground to fall on at night, so a
        // hairline keeps the card readable there. `flexGrow` makes the plates
        // in one grid row the same height.
        style={{
          flexGrow: 1,
          borderWidth: 1,
          borderColor: lit ? theme.colors.primary : theme.colors.outline,
        }}
      >
        {/*
        Three states, not two: without the skeleton every plate jumps 200pt
        taller the moment Wikipedia answers. `animated={false}` because every
        plate on the screen would pulse at once, which reads as flicker.
      */}
        {photo ? (
          <Card.Media height={PHOTO_HEIGHT}>
            {/*
            The fade sits on a wrapper: the image's own transition is
            `SOURCE_ONLY`, and the FLIP reads that one.
          */}
            <Motion.View
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition="fold"
              style={{ width: '100%', height: '100%' }}
            >
              {/*
              `layoutId` pairs this with the detail hero: touching the plate
              FLIPs this exact image into the next screen.
            */}
              <Motion.Image
                layoutId={`trek-photo-${trek.id}`}
                source={{ uri: photo }}
                resizeMode="cover"
                transition={SOURCE_ONLY}
                style={{ width: '100%', height: '100%' }}
                accessibilityIgnoresInvertColors
              />
            </Motion.View>
          </Card.Media>
        ) : loading ? (
          <Card.Media height={PHOTO_HEIGHT}>
            <Skeleton
              width="100%"
              height="100%"
              shape="rectangle"
              animated={false}
            />
          </Card.Media>
        ) : null}

        <Card.Content>
          <Typography
            variant="labelSmall"
            color={theme.colors.onSurfaceVariant}
          >
            {sheetName(trek.lat, trek.lon)} · {trek.district.toUpperCase()}
          </Typography>

          <Typography variant={isSummit ? 'headlineSmall' : 'titleLarge'}>
            {trek.name}{' '}
            <Typography
              variant="titleSmall"
              color={theme.colors.onSurfaceVariant}
            >
              {trek.nameMr}
            </Typography>
          </Typography>

          <Typography
            variant="bodySmall"
            color={theme.colors.onSurfaceVariant}
          >
            {trek.subtitle}
          </Typography>

          {/*
            Time, not gradient: half the routes have no sourced distance, and
            a plate with a blank figure reads as a printing fault.
          */}
          <Row gap="md" py="sm">
            <Stat label="HEIGHT" value={`${trek.elevationM} m`} />
            <Stat label="GAIN" value={`${elevationGain(trek, route)} m`} />
            <Stat label="ASCENT" value={formatHours(route.ascentHours)} />
          </Row>

          <Row gap="sm" wrap>
            <Tag>{route.difficulty}</Tag>
            <Tag>{route.baseVillage}</Tag>
            {trek.routes.length > 1 ? (
              <Tag>{`${trek.routes.length} routes`}</Tag>
            ) : null}
          </Row>
        </Card.Content>
      </Card>
    </LinkPressable>
  )
}

/**
 * A static metadata pill. It must not take an `onPress`: a `Chip` with no
 * action is a label, but with one it is a `<button>` inside the plate's own
 * button on the web, which is a hydration error.
 */
function Tag({ children }: { children: string }) {
  const theme = useTheme()

  return (
    <Chip
      // Without a veil a contour line crosses the label, which reads as a
      // printing slip rather than as a pill lying on a sheet.
      containerColor={withAlpha(theme.colors.surface, SURFACE_ALPHA)}
      // `containerColor` also sets the border, so the veil erases the
      // outline. State it back.
      style={{ borderColor: theme.colors.outline }}
    >
      {children}
    </Chip>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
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
