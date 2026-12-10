import {
  Card,
  Column,
  Divider,
  Row,
  Skeleton,
  Typography,
} from '@rootnative/components'
import { useTheme } from '@rootnative/core'
import { Motion, usePresence } from '@rootnative/inertia'
import type { Href } from 'expo-router'
import type { ReactNode } from 'react'
import { useDetailLevel } from '../data/detail'
import type { EnrichedTrek, Route, SeasonMark } from '../data/types'
import { elevationGain, formatHours } from '../data/types'
import { SURFACE_ALPHA, withAlpha } from '../theme/color'
import { plate } from '../theme/motion'
import { GradeMark } from './GradeMark'
import { LinkPressable } from './LinkPressable'

/**
 * One trek, as a plate pasted onto the sheet.
 *
 * On mount the plate settles onto the desk, on press it sinks, and `layout`
 * and `exit` carry the filter. The arrival, the press and the move use the
 * `plate` token. The exit rises on `PLATE_FADE`, so the plates after it move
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
  /** The season mark of the trek now, from `seasonMarks`. */
  seasonMark?: SeasonMark
  /** From the reader to the base village, in a straight line. */
  distanceKm?: number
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

/**
 * The caption text of each mark. `OFF SEASON`, not `OUT OF SEASON`: the
 * longer text wraps the caption on the narrowest plate.
 */
const SEASON_MARK_LABEL: Record<SeasonMark, string> = {
  'in-season': 'IN SEASON',
  'off-season': 'OFF SEASON',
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
export const PHOTO_HEIGHT = 140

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
export const PLATE_FADE = { type: 'timing', duration: 200 } as const

/** Where an arriving plate starts: 12pt low, and clear. */
export const PLATE_ENTER = { opacity: 0, translateY: 12 }

export const PLATE_SHOWN = { opacity: 1, translateY: 0 }

/** Where a leaving plate goes: up the same 12pt it settled through. */
export const PLATE_EXIT = { opacity: 0, translateY: -12 }

export function TrekCard({
  trek,
  route,
  loading,
  href,
  width,
  lit = false,
  seasonMark,
  distanceKm,
  onHover,
  animateLayout = true,
  onExitEnd,
}: TrekCardProps) {
  const theme = useTheme()
  const presence = usePresence()
  const full = useDetailLevel() === 'full'
  const leaving = presence?.isPresent === false

  // Survey of India convention: a peak takes italic, a fort stays roman.
  const isSummit = trek.features.includes('summit')

  const photo = trek.enrichment?.imageUrl
  // Under 0.5 km rounds to "0 KM", which looks like a fault.
  const km =
    distanceKm === undefined ? undefined : Math.max(1, Math.round(distanceKm))

  return (
    <LinkPressable
      href={href}
      accessibilityLabel={`${trek.name}, ${trek.subtitle}${km === undefined ? '' : `, ${km} kilometres away`}${seasonMark ? `, ${SEASON_MARK_LABEL[seasonMark].toLowerCase()} now` : ''}`}
      initial={PLATE_ENTER}
      animate={PLATE_SHOWN}
      // A filtered-out plate rises the same 12pt it settled through, so
      // removal reads as the reverse of the deal.
      exit={PLATE_EXIT}
      // No `delay`: the `<Stagger>` around the list adds it, so a reordering
      // filter re-derives every delay instead of reading a stale `index` prop.
      transition={{
        opacity: PLATE_FADE,
        translateY: leaving ? PLATE_FADE : plate,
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
        Three states, not two: without the skeleton every plate jumps a
        photo's height taller the moment Wikipedia answers. `animated={false}`
        because every plate on the screen would pulse at once, which reads as
        flicker.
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
            {trek.district.toUpperCase()}
            {km === undefined ? '' : ` · ${km} KM`}
            {/*
              In the caption line, not as a tag: the gallery knows the date
              only after hydration, and a new tag can wrap its row and push
              the plate taller after the first paint.
            */}
            {seasonMark ? (
              <Typography variant="labelSmall" color={theme.colors.primary}>
                {` · ${SEASON_MARK_LABEL[seasonMark]}`}
              </Typography>
            ) : null}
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

          <Typography variant="bodySmall" color={theme.colors.onSurfaceVariant}>
            {trek.subtitle}
          </Typography>

          <Divider style={{ marginTop: theme.spacing.sm }} />

          {/*
            Time, not gradient: half the routes have no sourced distance, and
            a plate with a blank figure reads as a printing fault.
          */}
          {/*
            `wrap`: on a 320pt phone the longest row, Korigad's, is wider
            than the card, and its last stat ran past the edge.
          */}
          {/*
            The `simple` level keeps one row of the same height, so a change
            of level doesn't move the plates.
          */}
          <Row
            justify={full ? 'space-between' : 'flex-start'}
            wrap
            columnGap={full ? 'md' : 'xl'}
            rowGap="sm"
            py="xs"
          >
            <Stat
              label="GRADE"
              value={route.difficulty}
              mark={<GradeMark grade={route.difficulty} />}
            />
            <Stat
              label={full ? 'ASCENT' : 'TIME UP'}
              value={formatHours(route.ascentHours)}
            />
            {full ? (
              <>
                <Stat label="GAIN" value={`${elevationGain(trek, route)} m`} />
                <Stat label="HEIGHT" value={`${trek.elevationM} m`} />
              </>
            ) : null}
          </Row>

          <Typography
            variant="labelSmall"
            color={theme.colors.onSurfaceVariant}
          >
            FROM {route.baseVillage.toUpperCase()}
            {trek.routes.length > 1 ? ` · ${trek.routes.length} ROUTES` : ''}
          </Typography>
        </Card.Content>
      </Card>
    </LinkPressable>
  )
}

interface StatProps {
  label: string
  value: string
  /** A sign before the value, such as `GradeMark`. */
  mark?: ReactNode
}

function Stat({ label, value, mark }: StatProps) {
  const theme = useTheme()

  return (
    <Column>
      <Typography variant="labelSmall" color={theme.colors.onSurfaceVariant}>
        {label}
      </Typography>
      <Row gap="sm" align="center">
        {mark}
        <Typography variant="labelLarge">{value}</Typography>
      </Row>
    </Column>
  )
}
