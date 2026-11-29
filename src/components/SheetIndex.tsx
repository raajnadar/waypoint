import { Row, Typography } from '@rootnative/components'
import { useTheme } from '@rootnative/core'
import { Motion, Stagger } from '@rootnative/inertia'
import { MotionLine } from '@rootnative/inertia-svg'
import type { Href } from 'expo-router'
import { useState } from 'react'
import { View, type LayoutChangeEvent, type ViewStyle } from 'react-native'
import Svg, { Circle, G, Polygon, Rect } from 'react-native-svg'
import { position, type EnrichedTrek } from '../data/types'
import { SURFACE_ALPHA, withAlpha } from '../theme/color'
import { FACE } from '../theme/fonts'
import { useContour } from '../theme/mode'
import { ink, plate, withDelay } from '../theme/motion'
import { lampStroke } from './lampStroke'
import { LinkPressable } from './LinkPressable'
import { isHiddenMeasure } from './sheetLayout'

/**
 * The index to sheets: every route plotted on the graticule of the Survey of
 * India 1:50,000 series, one cell per sheet.
 *
 * The frame draws itself line by line on `ink`, and the stations settle onto it
 * on `plate` once the pen is done, north to south. A station is a real control,
 * so it is a `Motion.Pressable` laid over the SVG rather than an SVG shape: it
 * gets a 44pt target, a role and a label on every platform.
 */

/** One 1:50,000 sheet covers 15′ of latitude by 15′ of longitude. */
const CELL = 0.25

/** Room for the latitude figures on the left and the longitude row on top. */
const GUTTER_LEFT = 52
const GUTTER_TOP = 20
/** Half a longitude figure, so the last one does not leave the frame. */
const GUTTER_RIGHT = 24

/**
 * The widest the frame gets. The area is tall and narrow, so a full-column
 * frame on a wide window runs to about four screens of height.
 */
const MAX_FRAME_WIDTH = 440

/**
 * The narrowest a `maxHeight` can make the frame, in points. A narrower map
 * has no room beside Harishchandragad for its own name. On a short window the
 * frame then runs a little past `maxHeight`.
 */
const MIN_FRAME_WIDTH = 260

/** How much a station symbol grows while its route is lit. */
const LIT_SCALE = 1.4

/** Gap between two lines of the graticule starting to draw, in ms. */
const LINE_INTERVAL = 50

/**
 * A new frame size moves a drawn line at once. `MotionLine` reads its static
 * props only at mount, so the geometry goes through `animate` on these.
 */
const SNAP = { type: 'no-animation' } as const
const SNAP_GEOMETRY = {
  x1: SNAP,
  y1: SNAP,
  x2: SNAP,
  y2: SNAP,
  strokeDasharray: SNAP,
}

/** Gap between two stations settling, in ms. */
const STATION_INTERVAL = 70

/** The touch target of a station, in points. */
const STATION = 44

/** The drawn size of a station symbol, in points. */
const SYMBOL = 18

/** The gap from a station to a name beside it: half the touch target. */
const SIDE_CLEAR = STATION / 2

/** The gap from a station to a name above or below it. */
const STACK_CLEAR = SYMBOL / 2 + 2

/**
 * How much each overlap counts against a place for a name, for each point of
 * overlap. A spill past the map edge counts 1: it only crowds the margin.
 * Covering another name or a symbol hides data, so it counts more. A sheet
 * number counts less: a name's ground hides it cleanly, and the reader loses
 * only a corner label.
 */
const COVER_WEIGHT = 3
const CELL_LABEL_WEIGHT = 0.25

/**
 * How opaque the frame and the station names sit over the sheet. Denser than
 * `SURFACE_ALPHA`: the contour texture behind a plate is decoration, but
 * inside the frame it reads as real terrain, and under a name it hides the
 * sheet number the name crosses.
 */
const INDEX_ALPHA = 0.86

interface Bounds {
  north: number
  south: number
  west: number
  east: number
}

/**
 * The smallest block of whole sheets that holds every point. A point on a
 * sheet edge still gets a cell on both sides of it.
 */
function sheetBounds(points: { lat: number; lon: number }[]): Bounds | null {
  if (points.length === 0) return null

  const lats = points.map((point) => point.lat)
  const lons = points.map((point) => point.lon)
  return {
    north: Math.floor(Math.max(...lats) / CELL) * CELL + CELL,
    south: Math.floor(Math.min(...lats) / CELL) * CELL,
    west: Math.floor(Math.min(...lons) / CELL) * CELL,
    east: Math.floor(Math.max(...lons) / CELL) * CELL + CELL,
  }
}

/** Every sheet edge from `from` to `to`, both ends included. */
function edges(from: number, to: number) {
  const count = Math.round(Math.abs(to - from) / CELL)
  const step = to > from ? CELL : -CELL
  return Array.from({ length: count + 1 }, (_, index) => from + index * step)
}

/**
 * The Survey of India number of the 1:50,000 sheet that holds a point, as
 * `E/10`. A 4° sheet splits into sixteen 1° sheets, lettered A–P down each
 * column from the north-west corner. Each 1° sheet splits the same way into
 * sheets numbered 1–16.
 */
export function sheetNumber(lat: number, lon: number) {
  const letter = String.fromCharCode(
    65 + (Math.floor(lon) % 4) * 4 + (3 - (Math.floor(lat) % 4)),
  )
  const column = Math.floor((lon - Math.floor(lon)) / CELL)
  const row = 3 - Math.floor((lat - Math.floor(lat)) / CELL)
  return `${letter}/${column * 4 + row + 1}`
}

interface Size {
  width: number
  height: number
}

interface Box extends Size {
  x: number
  y: number
}

/** Where a name sits: its top-left corner, as an offset from its station. */
interface LabelPlacement {
  x: number
  y: number
  /** How the two lines align, so they hug the symbol. */
  align: 'flex-start' | 'flex-end'
}

interface PlottedStation {
  key: string
  px: number
  py: number
  size: Size
}

function overlap(a: Box, b: Box) {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return width > 0 && height > 0 ? width * height : 0
}

/** The places a name can take, best first. */
function labelCandidates(
  { width, height }: Size,
  preferLeft: boolean,
): LabelPlacement[] {
  const at = (x: number, y: number, align: LabelPlacement['align']) => ({
    x,
    y,
    align,
  })
  const above = -STACK_CLEAR - height
  const right = at(SIDE_CLEAR, -height / 2, 'flex-start')
  const left = at(-SIDE_CLEAR - width, -height / 2, 'flex-end')
  const aboveRight = at(-SYMBOL / 2, above, 'flex-start')
  const belowRight = at(-SYMBOL / 2, STACK_CLEAR, 'flex-start')
  const aboveLeft = at(SYMBOL / 2 - width, above, 'flex-end')
  const belowLeft = at(SYMBOL / 2 - width, STACK_CLEAR, 'flex-end')
  const aboveMiddle = at(-width / 2, above, 'flex-start')
  const belowMiddle = at(-width / 2, STACK_CLEAR, 'flex-start')

  return [
    ...(preferLeft
      ? [left, right, aboveLeft, belowLeft, aboveRight, belowRight]
      : [right, left, aboveRight, belowRight, aboveLeft, belowLeft]),
    aboveMiddle,
    belowMiddle,
  ]
}

/** Enough passes for a cluster of names to settle. Each pass moves fewer. */
const MAX_LABEL_PASSES = 8

/**
 * A place for each name, so that no name covers another name or a station
 * symbol, and no name leaves the map. A name with no free place takes the
 * place that covers the least.
 *
 * The first pass runs north to south, and each name avoids the names before
 * it. Then each name moves to its best place given all the others, until no
 * name moves. One pass is not enough for a cluster: a name placed early can
 * take the only free place of a name after it.
 *
 * A station in the east third of the map tries the west side first, because
 * a name to its east runs off the frame.
 */
function placeLabels(
  stations: PlottedStation[],
  map: Size,
  cellLabels: Box[],
): Map<string, LabelPlacement> {
  const symbols = stations.map((station) => ({
    x: station.px - SYMBOL / 2 - 2,
    y: station.py - SYMBOL / 2 - 2,
    width: SYMBOL + 4,
    height: SYMBOL + 4,
  }))
  const frame = { x: 0, y: 0, ...map }

  // The part of each option's cost that the other names don't change.
  const options = stations.map((station, index) =>
    labelCandidates(station.size, station.px > map.width * 0.6).map(
      (placement, rank) => {
        const box = {
          x: station.px + placement.x,
          y: station.py + placement.y,
          ...station.size,
        }
        let cost = box.width * box.height - overlap(box, frame)
        symbols.forEach((symbol, other) => {
          if (other !== index) cost += overlap(box, symbol) * COVER_WEIGHT
        })
        for (const cell of cellLabels) {
          cost += overlap(box, cell) * CELL_LABEL_WEIGHT
        }
        // Breaks a tie in list order, and never outweighs a real overlap.
        cost += rank * 0.01
        return { placement, box, cost }
      },
    ),
  )

  const chosen: number[] = stations.map(() => -1)
  const costOf = (index: number, option: number) => {
    const { box, cost } = options[index][option]
    let total = cost
    chosen.forEach((pick, other) => {
      if (other !== index && pick >= 0) {
        total += overlap(box, options[other][pick].box) * COVER_WEIGHT
      }
    })
    return total
  }

  for (let pass = 0; pass < MAX_LABEL_PASSES; pass++) {
    let moved = false
    for (const index of stations.keys()) {
      let best = chosen[index]
      let bestCost = best >= 0 ? costOf(index, best) : Infinity
      for (const option of options[index].keys()) {
        const cost = costOf(index, option)
        if (cost < bestCost) {
          best = option
          bestCost = cost
        }
      }
      if (best !== chosen[index]) {
        chosen[index] = best
        moved = true
      }
    }
    if (!moved) break
  }

  return new Map(
    stations.map((station, index) => [
      station.key,
      options[index][chosen[index]].placement,
    ]),
  )
}

/**
 * The size of a name before it is measured. The static export can't measure
 * text, so its first render places the names from this.
 */
function estimateLabel(trek: EnrichedTrek): Size {
  return { width: trek.name.length * 8 + 8, height: 36 }
}

/** `73.25` as `73°15′`. */
function degrees(value: number) {
  const whole = Math.floor(value)
  const minutes = Math.round((value - whole) * 60)
  return `${whole}°${String(minutes).padStart(2, '0')}′`
}

interface SheetIndexProps {
  treks: EnrichedTrek[]
  /** The route a station opens, as a link, so web can open it in a new tab. */
  hrefFor: (trek: EnrichedTrek) => Href
  /**
   * The tallest the frame may get, in points. The area is tall and narrow, so
   * a side panel that must stay in the window caps the frame by height.
   */
  maxHeight?: number
  /** The id of the route to mark, such as the plate under the pointer. */
  litId?: string | null
  /** Called with a route id when the pointer enters a station, null on leave. */
  onLight?: (id: string | null) => void
}

export function SheetIndex({
  treks,
  hrefFor,
  maxHeight,
  litId = null,
  onLight,
}: SheetIndexProps) {
  const theme = useTheme()
  const contour = useContour()
  const [available, setAvailable] = useState(0)
  const [labelSizes, setLabelSizes] = useState<Record<string, Size>>({})

  function handleLayout(event: LayoutChangeEvent) {
    if (isHiddenMeasure(event)) return
    setAvailable(event.nativeEvent.layout.width)
  }

  function handleLabelLayout(key: string, event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout
    // On web the measure layer reports a size of 0 as it unmounts, after the
    // real size is stored.
    if (width === 0 || height === 0) return
    // A box a fraction narrower than its text wraps the text. Web reports
    // whole pixels, rounded down, so the width gets one more point.
    const size = { width: Math.ceil(width) + 1, height: Math.ceil(height) }
    setLabelSizes((current) =>
      current[key]?.width === size.width &&
      current[key]?.height === size.height
        ? current
        : { ...current, [key]: size },
    )
  }

  const plotted = treks.flatMap((trek) => {
    const at = position(trek)
    return at ? [{ trek, ...at }] : []
  })
  const bounds = sheetBounds(plotted)

  if (!bounds || available <= 0) {
    return <View style={{ width: '100%' }} onLayout={handleLayout} />
  }

  const { north, south, west, east } = bounds
  // A degree of longitude is shorter than a degree of latitude away from the
  // equator, so the frame is taller than the plain ratio of the two spans.
  const middle = (((north + south) / 2) * Math.PI) / 180
  const aspect = (north - south) / ((east - west) * Math.cos(middle))
  const fitHeight =
    maxHeight === undefined
      ? Infinity
      : (maxHeight - GUTTER_TOP) / aspect + GUTTER_LEFT + GUTTER_RIGHT
  const frameWidth = Math.min(
    available,
    MAX_FRAME_WIDTH,
    Math.max(fitHeight, MIN_FRAME_WIDTH),
  )
  const mapWidth = frameWidth - GUTTER_LEFT - GUTTER_RIGHT
  const mapHeight = mapWidth * aspect

  const x = (lon: number) => ((lon - west) / (east - west)) * mapWidth
  const y = (lat: number) => ((north - lat) / (north - south)) * mapHeight

  const meridians = edges(west, east)
  const parallels = edges(north, south)
  // The neatline and the 1° lines carry ink; the sheet edges inside them are
  // the lighter graticule.
  const major = (value: number, ends: number[]) =>
    ends.includes(value) || Number.isInteger(value)

  const lines = [
    ...meridians.map((lon) => ({
      key: `m${lon}`,
      x1: x(lon),
      y1: 0,
      x2: x(lon),
      y2: mapHeight,
      major: major(lon, [west, east]),
    })),
    ...parallels.map((lat) => ({
      key: `p${lat}`,
      x1: 0,
      y1: y(lat),
      x2: mapWidth,
      y2: y(lat),
      major: major(lat, [north, south]),
    })),
  ]
  const drawn = lines.length * LINE_INTERVAL + ink.duration * 0.5

  const cells = meridians.slice(0, -1).flatMap((lon) =>
    parallels.slice(0, -1).map((lat) => ({
      key: `${lat}:${lon}`,
      left: x(lon),
      top: y(lat),
      number: sheetNumber(lat - CELL / 2, lon + CELL / 2),
    })),
  )

  const stations = plotted
    .map((point) => ({
      ...point,
      key: point.trek.id,
      px: x(point.lon),
      py: y(point.lat),
      size: labelSizes[labelKey(point.trek)] ?? estimateLabel(point.trek),
    }))
    .sort((a, b) => b.lat - a.lat)

  // The mono figures run about 7pt to a character.
  const cellLabels = cells.map((cell) => ({
    x: cell.left + 4,
    y: cell.top + 3,
    width: cell.number.length * 7,
    height: 14,
  }))
  const placements = placeLabels(
    stations,
    { width: mapWidth, height: mapHeight },
    cellLabels,
  )
  const unmeasured = stations.filter(
    (station) => !labelSizes[labelKey(station.trek)],
  )

  return (
    <View
      style={{ width: '100%', alignItems: 'center' }}
      onLayout={handleLayout}
    >
      <View
        style={{ width: frameWidth, height: GUTTER_TOP + mapHeight }}
        accessibilityLabel={`Index to sheets, ${degrees(south)} to ${degrees(north)} north, ${degrees(west)} to ${degrees(east)} east`}
      >
        <View
          style={{
            position: 'absolute',
            left: GUTTER_LEFT,
            top: GUTTER_TOP,
            width: mapWidth,
            height: mapHeight,
            backgroundColor: withAlpha(theme.colors.surface, INDEX_ALPHA),
          }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Svg width={mapWidth} height={mapHeight}>
            {lines.map((line, index) => {
              const length = Math.ceil(
                Math.hypot(line.x2 - line.x1, line.y2 - line.y1),
              )
              const paint = lampStroke(
                line.major ? contour.ink : contour.grid,
              )

              return (
                <G
                  // Not keyed by size: a new line draws itself again, and the
                  // frame follows the window height beside the plates.
                  key={line.key}
                  {...paint.group}
                >
                  <MotionLine
                    x1={line.x1}
                    y1={line.y1}
                    x2={line.x2}
                    y2={line.y2}
                    {...paint.shape}
                    strokeWidth={line.major ? 1.4 : 0.8}
                    strokeDasharray={[length]}
                    strokeDashoffset={length}
                    animate={{
                      x1: line.x1,
                      y1: line.y1,
                      x2: line.x2,
                      y2: line.y2,
                      strokeDasharray: [length],
                      strokeDashoffset: 0,
                      ...paint.shape,
                    }}
                    transition={{
                      ...SNAP_GEOMETRY,
                      strokeDashoffset: withDelay(ink, index * LINE_INTERVAL),
                      stroke: 'lamp',
                    }}
                  />
                </G>
              )
            })}
          </Svg>

          <Motion.View
            style={{ position: 'absolute', inset: 0 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ type: 'timing', duration: 400, delay: drawn }}
          >
            {cells.map((cell) => (
              <Typography
                key={cell.key}
                variant="labelSmall"
                color={theme.colors.onSurfaceVariant}
                style={{
                  position: 'absolute',
                  left: cell.left + 4,
                  top: cell.top + 3,
                }}
              >
                {cell.number}
              </Typography>
            ))}
          </Motion.View>
        </View>

        <View
          style={{ position: 'absolute', inset: 0 }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {meridians.map((lon) => (
            <Typography
              key={lon}
              variant="labelSmall"
              color={theme.colors.onSurfaceVariant}
              style={{
                position: 'absolute',
                top: 0,
                left: GUTTER_LEFT + x(lon) - 30,
                width: 60,
                textAlign: 'center',
              }}
            >
              {degrees(lon)}
            </Typography>
          ))}
          {parallels.map((lat) => (
            <Typography
              key={lat}
              variant="labelSmall"
              color={theme.colors.onSurfaceVariant}
              style={{
                position: 'absolute',
                left: 0,
                top: GUTTER_TOP + y(lat) - 7,
                width: GUTTER_LEFT - 6,
                textAlign: 'right',
              }}
            >
              {degrees(lat)}
            </Typography>
          ))}
        </View>

        <Stagger interval={STATION_INTERVAL} delay={drawn}>
          {stations.map((station) => {
            const placement = placements.get(station.key)

            return (
              <Station
                key={station.key}
                trek={station.trek}
                center={{
                  left: GUTTER_LEFT + station.px,
                  top: GUTTER_TOP + station.py,
                }}
                label={placement && { ...placement, ...station.size }}
                href={hrefFor(station.trek)}
                lit={station.trek.id === litId}
                onLight={onLight}
              />
            )
          })}
        </Stagger>

        {/*
          Each name is measured here once, unseen, so `placeLabels` works from
          its real size. The stations wait for the frame to draw, so the names
          have their places long before they show.
        */}
        {unmeasured.length > 0 ? (
          <View
            style={MEASURE_LAYER}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {unmeasured.map((station) => (
              <View
                key={station.key}
                onLayout={(event) =>
                  handleLabelLayout(labelKey(station.trek), event)
                }
              >
                <StationLabel trek={station.trek} lit={false} />
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  )
}

const MEASURE_LAYER: ViewStyle = {
  position: 'absolute',
  left: 0,
  top: 0,
  opacity: 0,
  pointerEvents: 'none',
  alignItems: 'flex-start',
}

/** Two names with the same text and lettering have the same size. */
function labelKey(trek: EnrichedTrek) {
  return `${trek.name}|${trek.elevationM}|${trek.features.includes('summit')}`
}

interface StationProps {
  trek: EnrichedTrek
  /** The station's position in the frame. */
  center: { left: number; top: number }
  label?: LabelPlacement & Size
  href: Href
  lit: boolean
  onLight?: (id: string | null) => void
}

/**
 * One plotted route: the symbol, the name and the spot height.
 *
 * The control is the 44pt box around the symbol. The name hangs outside it,
 * wherever `placeLabels` put it. On web the name is inside the link, so it
 * takes a click too. Native hit-tests only inside the box, so there the
 * symbol is the target.
 */
function Station({ trek, center, label, href, lit, onLight }: StationProps) {
  const isSummit = trek.features.includes('summit')

  return (
    <LinkPressable
      href={href}
      accessibilityLabel={`${trek.name}, ${trek.elevationM} metres`}
      style={{
        position: 'absolute',
        left: center.left - STATION / 2,
        top: center.top - STATION / 2,
        width: STATION,
        height: STATION,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{
        opacity: { type: 'timing', duration: 200 },
        scale: plate,
      }}
      gesture={{ pressed: { scale: 0.94 } }}
      onHoverIn={onLight ? () => onLight(trek.id) : undefined}
      onHoverOut={onLight ? () => onLight(null) : undefined}
    >
      {/*
        The outer `Stagger` holds each station until the frame is drawn, and
        it delays every later `animate` change in the subtree too. This one
        gives the symbol a delay of 0, so it answers the pointer at once.
      */}
      <Stagger interval={0}>
        <Motion.View
          animate={{ scale: lit ? LIT_SCALE : 1 }}
          transition="press"
        >
          <StationSymbol summit={isSummit} />
        </Motion.View>
      </Stagger>
      {label ? (
        <View
          style={{
            position: 'absolute',
            left: STATION / 2 + label.x,
            top: STATION / 2 + label.y,
            width: label.width,
          }}
        >
          <StationLabel trek={trek} lit={lit} align={label.align} />
        </View>
      ) : null}
    </LinkPressable>
  )
}

/**
 * A station's name and spot height. The name follows the sheet's lettering
 * rule — italic for a peak, roman for a fort.
 */
function StationLabel({
  trek,
  lit,
  align = 'flex-start',
}: {
  trek: EnrichedTrek
  lit: boolean
  align?: LabelPlacement['align']
}) {
  const theme = useTheme()
  const isSummit = trek.features.includes('summit')
  const ground = lit ? theme.colors.secondaryContainer : theme.colors.surface

  // No `numberOfLines`: on web it clips the text, so the measure layer reads a
  // width of 0.
  return (
    <View
      style={{
        alignItems: align,
        paddingHorizontal: 4,
        backgroundColor: withAlpha(ground, INDEX_ALPHA),
      }}
    >
      <Typography
        variant="titleSmall"
        style={isSummit ? { fontFamily: FACE.serifMediumItalic } : undefined}
      >
        {trek.name}
      </Typography>
      <Typography
        variant="labelSmall"
        color={theme.colors.onSurfaceVariant}
      >
        {trek.elevationM} M
      </Typography>
    </View>
  )
}

/** The key to the two station symbols. */
export function SheetLegend() {
  return (
    <Row gap="lg" align="center" wrap>
      <LegendEntry summit label="Summit" />
      <LegendEntry summit={false} label="Fort" />
    </Row>
  )
}

function LegendEntry({ summit, label }: { summit: boolean; label: string }) {
  return (
    <Row gap="xs" align="center">
      <StationSymbol summit={summit} />
      <Typography
        variant="titleSmall"
        style={summit ? { fontFamily: FACE.serifMediumItalic } : undefined}
      >
        {label}
      </Typography>
    </Row>
  )
}

/**
 * The map symbol for a station: a triangulation triangle for a summit, a
 * walled square for a fort.
 */
export function StationSymbol({ summit }: { summit: boolean }) {
  const theme = useTheme()
  const contour = useContour()
  const paper = withAlpha(theme.colors.surface, SURFACE_ALPHA)

  return (
    <Svg width={SYMBOL} height={SYMBOL} viewBox="0 0 18 18">
      {summit ? (
        <>
          <Polygon
            points="9,2 16.5,15.5 1.5,15.5"
            stroke={contour.line}
            strokeWidth={1.5}
            fill={paper}
          />
          <Circle cx={9} cy={11} r={1.8} fill={contour.line} />
        </>
      ) : (
        <>
          <Rect
            x={2.5}
            y={2.5}
            width={13}
            height={13}
            stroke={contour.line}
            strokeWidth={1.5}
            fill={paper}
          />
          <Rect x={6.5} y={6.5} width={5} height={5} fill={contour.line} />
        </>
      )}
    </Svg>
  )
}
