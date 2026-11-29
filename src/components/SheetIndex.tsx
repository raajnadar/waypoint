import { IconButton, Row, Typography } from '@rootnative/components'
import { useTheme } from '@rootnative/core'
import {
  GestureDetector,
  useDoubleTap,
  useGestures,
  usePan,
  usePinch,
  type PanEvent,
  type PinchEvent,
} from '@rootnative/impulse'
import {
  Motion,
  Stagger,
  useAnimator,
  useMotionValue,
  type SharedValue,
} from '@rootnative/inertia'
import { MotionLine } from '@rootnative/inertia-svg'
import { Animated, useAnimatedStyle } from '@rootnative/inertia/reanimated'
import type { Href } from 'expo-router'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react'
import {
  Platform,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native'
import Svg, { Circle, G, Line, Polygon, Rect } from 'react-native-svg'
import { position, type EnrichedTrek } from '../data/types'
import { SURFACE_ALPHA, withAlpha } from '../theme/color'
import { FACE } from '../theme/fonts'
import { useContour } from '../theme/mode'
import { ink, plate, withDelay } from '../theme/motion'
import { lampStroke } from './lampStroke'
import { LinkPressable } from './LinkPressable'
import { isHiddenMeasure } from './sheetLayout'

/**
 * The index to sheets: every trek plotted on the graticule of the Survey of
 * India 1:50,000 series, one cell per sheet.
 *
 * The frame draws itself line by line on `ink`, and the stations settle onto it
 * on `plate` once the pen is done, north to south. A station is a real control,
 * so it is a `Motion.Pressable` laid over the SVG rather than an SVG shape: it
 * gets a 44pt target, a role and a label on every platform.
 *
 * The reader can zoom in on a crowded cluster: a pinch or a double tap on a
 * touch screen, a trackpad pinch on the web, or the buttons under the frame.
 * Names keep their size, so a deeper zoom has room for more of them.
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
 * Covering another name, a symbol or a degree figure hides data, so it counts
 * more. A sheet number counts less: a name's ground hides it cleanly, and the
 * reader loses only a corner label.
 */
const COVER_WEIGHT = 3
const CELL_LABEL_WEIGHT = 0.25

/**
 * A trek at least this many degrees from its nearest neighbour, north to
 * south or east to west, sits off the frame. A mark at the edge points to it,
 * as a survey sheet points to a place past its neatline. Without this, one far
 * trek stretches the frame by rows of empty sheets and shrinks the rest.
 */
const OFF_SHEET_GAP = 0.5

/** How far inside the frame edge an off-sheet mark sits, in points. */
const EDGE_INSET = SYMBOL / 2 + 2

/** The deepest zoom, as a multiple of the whole sheet. */
const MAX_ZOOM = 4

/** How much one button press or one double tap zooms in or out. */
const ZOOM_STEP = 2

/** How much a trackpad pinch zooms for each pixel of wheel travel. */
const WHEEL_RATE = 0.01

/** How long a trackpad pinch rests before the names move, in ms. */
const WHEEL_SETTLE = 150

/** Room above and below the latitude figures, so the end ones show in full. */
const FIGURE_PAD = 8

/** Half the height of a degree figure, so it centres on its line. */
const FIGURE_HALF_HEIGHT = 7

/** Half the width of a longitude figure, which centres on its meridian. */
const LONGITUDE_HALF = 30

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

/**
 * The lowest and highest value of the largest group, where a gap of
 * `OFF_SHEET_GAP` or more splits two groups.
 */
function mainRange(values: number[]): [number, number] {
  const sorted = [...values].sort((a, b) => a - b)
  let best = { start: 0, end: 0 }
  let start = 0
  for (let index = 1; index <= sorted.length; index++) {
    const split =
      index === sorted.length ||
      sorted[index] - sorted[index - 1] >= OFF_SHEET_GAP
    if (!split) continue
    if (index - start > best.end - best.start) best = { start, end: index }
    start = index
  }
  return [sorted[best.start], sorted[best.end - 1]]
}

function clamp(value: number, low: number, high: number) {
  return Math.min(Math.max(value, low), high)
}

/**
 * The nearest offset of the zoomed sheet that still fills the frame. `size` is
 * the width or the height of the frame, and the sheet is `size * zoom` long.
 */
function clampOffset(offset: number, size: number, zoom: number) {
  'worklet'
  return Math.min(0, Math.max(size - size * zoom, offset))
}

/** The frame and the map inside it, fitted to the width and to `maxHeight`. */
function frameSize(bounds: Bounds, available: number, maxHeight?: number) {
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
  return { frameWidth, mapWidth, mapHeight: mapWidth * aspect }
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

/**
 * The number of the 4° sheet that holds a point, such as `47`. The series
 * counts nine 4° sheets down each 4° column of longitude, so this holds only
 * from 72° E to 80° E, which covers the Sahyadri.
 */
function degreeSheetNumber(lat: number, lon: number) {
  return 51 + 9 * (Math.floor(lon / 4) - 18) - Math.floor(lat / 4)
}

/** The full number of the sheet that holds a point, as `47 E/10`. */
export function sheetName(lat: number, lon: number) {
  return `${degreeSheetNumber(lat, lon)} ${sheetNumber(lat, lon)}`
}

/** The 1° sheets that hold these points, as `47 E`, in number order. */
export function degreeSheets(points: { lat: number; lon: number }[]) {
  const names = points.map(
    ({ lat, lon }) =>
      `${degreeSheetNumber(lat, lon)} ${sheetNumber(lat, lon)[0]}`,
  )
  return [...new Set(names)].sort()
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
  /** The higher station keeps its name when two names collide. */
  elevation: number
}

/** Something a name should not cover, and how much covering it costs. */
interface Obstacle {
  box: Box
  weight: number
}

interface PlacedLabel extends LabelPlacement {
  /** True when every place covers a name or a symbol. */
  hidden: boolean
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
 *
 * Last, the highest station first, each name takes the cheapest place that
 * covers no name or symbol and stays on the map. A name with no such place is
 * hidden. Two names on top of each other read as neither.
 */
function placeLabels(
  stations: PlottedStation[],
  map: Size,
  obstacles: Obstacle[],
): Map<string, PlacedLabel> {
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
        for (const obstacle of obstacles) {
          cost += overlap(box, obstacle.box) * obstacle.weight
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

  const hard = obstacles.filter((obstacle) => obstacle.weight >= COVER_WEIGHT)
  const inRoom = (box: Box) => overlap(box, frame) === box.width * box.height

  const shown: Box[] = []
  const placed = new Map<string, PlacedLabel>()
  const byHeight = [...stations.keys()].sort(
    (a, b) => stations[b].elevation - stations[a].elevation,
  )
  for (const index of byHeight) {
    const isFree = (box: Box) =>
      inRoom(box) &&
      !shown.some((other) => overlap(box, other) > 0) &&
      !symbols.some(
        (symbol, other) => other !== index && overlap(box, symbol) > 0,
      ) &&
      !hard.some((obstacle) => overlap(box, obstacle.box) > 0)

    const settled = options[index][chosen[index]]
    const free = [
      settled,
      ...[...options[index]].sort((a, b) => a.cost - b.cost),
    ].find((option) => isFree(option.box))

    if (free) shown.push(free.box)
    placed.set(stations[index].key, {
      ...(free ?? settled).placement,
      hidden: !free,
    })
  }

  return placed
}

/**
 * The size of a name before it is measured. The static export can't measure
 * text, so its first render places the names from this.
 */
function estimateLabel(trek: EnrichedTrek, detail?: string): Size {
  const figures = Math.max(spotHeight(trek).length, detail?.length ?? 0) * 7
  return {
    width: Math.max(trek.name.length * 8, figures) + 8,
    height: detail ? 52 : 36,
  }
}

function spotHeight(trek: EnrichedTrek) {
  return `${trek.elevationM} M`
}

/** `73.25` as `73°15′`. */
function degrees(value: number) {
  const whole = Math.floor(value)
  const minutes = Math.round((value - whole) * 60)
  return `${whole}°${String(minutes).padStart(2, '0')}′`
}

interface SheetIndexProps {
  treks: EnrichedTrek[]
  /** The trek a station opens, as a link, so web can open it in a new tab. */
  hrefFor: (trek: EnrichedTrek) => Href
  /**
   * The tallest the frame may get, in points. The area is tall and narrow, so
   * a side panel that must stay in the window caps the frame by height.
   */
  maxHeight?: number
  /** The id of the trek to mark, such as the plate under the pointer. */
  litId?: string | null
  /** Called with a trek id when the pointer enters a station, null on leave. */
  onLight?: (id: string | null) => void
  /** Shown under the frame, beside the zoom buttons. The legend goes here. */
  footer?: ReactNode
}

export function SheetIndex({
  treks,
  hrefFor,
  maxHeight,
  litId = null,
  onLight,
  footer,
}: SheetIndexProps) {
  const theme = useTheme()
  const contour = useContour()
  const animate = useAnimator()
  const [available, setAvailable] = useState(0)
  const [labelSizes, setLabelSizes] = useState<Record<string, Size>>({})
  // A hidden name shows while its station is lit. A screen with no plates
  // passes no `litId`, so the pointer on the station lights it here.
  const [hoverId, setHoverId] = useState<string | null>(null)
  const shownId = litId ?? hoverId

  // The live zoom and pan run on the UI thread. `layoutZoom` is the zoom the
  // names and the graticule were laid out for, and it follows the live zoom
  // each time a gesture or a button settles.
  const [layoutZoom, setLayoutZoom] = useState(1)
  const panX = useMotionValue(0)
  const panY = useMotionValue(0)
  const viewport = useMotionValue({ width: 0, height: 0 })
  const lastZoom = useMotionValue(1)
  const viewportRef = useRef<ComponentRef<typeof View>>(null)

  const handlePinchBegin = useCallback(
    (event: PinchEvent) => {
      'worklet'
      lastZoom.value = event.scale
    },
    [lastZoom],
  )
  // Holds the point between the fingers still while the sheet grows.
  const handlePinchUpdate = useCallback(
    (event: PinchEvent) => {
      'worklet'
      const ratio = event.scale / lastZoom.value
      lastZoom.value = event.scale
      const { x, y } = event.focal
      const { width, height } = viewport.value
      panX.value = clampOffset(x - (x - panX.value) * ratio, width, event.scale)
      panY.value = clampOffset(
        y - (y - panY.value) * ratio,
        height,
        event.scale,
      )
    },
    [lastZoom, panX, panY, viewport],
  )
  const pinch = usePinch({
    min: 1,
    max: MAX_ZOOM,
    onBegin: handlePinchBegin,
    onUpdate: handlePinchUpdate,
    onPinchEnd: (event) => setLayoutZoom(event.scale),
  })
  const zoom = pinch.scale

  const handlePanUpdate = useCallback(
    (event: PanEvent) => {
      'worklet'
      const { width, height } = viewport.value
      panX.value = clampOffset(panX.value + event.change.x, width, zoom.value)
      panY.value = clampOffset(panY.value + event.change.y, height, zoom.value)
    },
    [panX, panY, viewport, zoom],
  )
  // Off at the whole sheet, so one finger on the map still scrolls the page.
  const pan = usePan({ enabled: layoutZoom > 1, onUpdate: handlePanUpdate })
  const doubleTap = useDoubleTap({
    maxDelay: 300,
    onDoubleTap: (event) =>
      zoomAbout(
        event.x,
        event.y,
        zoom.value < MAX_ZOOM ? zoom.value * ZOOM_STEP : 1,
      ),
  })
  const moves = useGestures([pinch, pan], { mode: 'simultaneous' })
  const gestures = useGestures([doubleTap, moves], { mode: 'exclusive' })

  /** Zoom to `target` about a point of the frame, on the `fold` token. */
  function zoomAbout(x: number, y: number, target: number) {
    const next = clamp(target, 1, MAX_ZOOM)
    const ratio = next / zoom.value
    const { width, height } = viewport.value
    animate(zoom, next, 'fold')
    animate(panX, clampOffset(x - (x - panX.value) * ratio, width, next), 'fold')
    animate(panY, clampOffset(y - (y - panY.value) * ratio, height, next), 'fold')
    setLayoutZoom(next)
  }

  function handleLight(id: string | null) {
    setHoverId(id)
    onLight?.(id)
  }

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

  const plotted = treks.map((trek) => ({ trek, ...position(trek) }))
  const [latLow, latHigh] = mainRange(plotted.map((point) => point.lat))
  const [lonLow, lonHigh] = mainRange(plotted.map((point) => point.lon))
  const onSheet = ({ lat, lon }: { lat: number; lon: number }) =>
    lat >= latLow && lat <= latHigh && lon >= lonLow && lon <= lonHigh
  const bounds = sheetBounds(plotted.filter(onSheet))
  const frame =
    bounds && available > 0 ? frameSize(bounds, available, maxHeight) : null

  // A new frame size keeps the zoom, so the pan must still fill the frame.
  const mapWidth = frame?.mapWidth ?? 0
  const mapHeight = frame?.mapHeight ?? 0
  useEffect(() => {
    viewport.value = { width: mapWidth, height: mapHeight }
    panX.value = clampOffset(panX.value, mapWidth, zoom.value)
    panY.value = clampOffset(panY.value, mapHeight, zoom.value)
  }, [viewport, panX, panY, zoom, mapWidth, mapHeight])

  // A trackpad pinch arrives as a wheel event with `ctrlKey`, which the
  // gesture handler never sees. A plain wheel still scrolls the page.
  const ready = frame !== null
  useEffect(() => {
    const node = viewportRef.current as unknown as HTMLElement | null
    if (Platform.OS !== 'web' || !ready || !node?.addEventListener) return
    const element = node
    let settle: ReturnType<typeof setTimeout> | undefined

    function handleWheel(event: WheelEvent) {
      if (!event.ctrlKey) return
      event.preventDefault()
      const box = element.getBoundingClientRect()
      const x = event.clientX - box.left
      const y = event.clientY - box.top
      const next = clamp(
        zoom.value * Math.exp(-event.deltaY * WHEEL_RATE),
        1,
        MAX_ZOOM,
      )
      const ratio = next / zoom.value
      zoom.value = next
      panX.value = clampOffset(x - (x - panX.value) * ratio, box.width, next)
      panY.value = clampOffset(y - (y - panY.value) * ratio, box.height, next)
      clearTimeout(settle)
      settle = setTimeout(() => setLayoutZoom(zoom.value), WHEEL_SETTLE)
    }

    element.addEventListener('wheel', handleWheel, { passive: false })
    return () => {
      element.removeEventListener('wheel', handleWheel)
      clearTimeout(settle)
    }
  }, [ready, zoom, panX, panY])

  if (!bounds || !frame) {
    return <View style={{ width: '100%' }} onLayout={handleLayout} />
  }

  const { north, south, west, east } = bounds
  const { frameWidth } = frame
  const sheetWidth = mapWidth * layoutZoom
  const sheetHeight = mapHeight * layoutZoom

  // Positions on the whole sheet, at zoom 1. The UI thread multiplies them by
  // the live zoom.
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
      x1: x(lon) * layoutZoom,
      y1: 0,
      x2: x(lon) * layoutZoom,
      y2: sheetHeight,
      major: major(lon, [west, east]),
    })),
    ...parallels.map((lat) => ({
      key: `p${lat}`,
      x1: 0,
      y1: y(lat) * layoutZoom,
      x2: sheetWidth,
      y2: y(lat) * layoutZoom,
      major: major(lat, [north, south]),
    })),
  ]
  const drawn = lines.length * LINE_INTERVAL + ink.duration * 0.5

  const cells = meridians.slice(0, -1).flatMap((lon) =>
    parallels.slice(0, -1).map((lat) => ({
      key: `${lat}:${lon}`,
      left: x(lon) * layoutZoom,
      top: y(lat) * layoutZoom,
      number: sheetNumber(lat - CELL / 2, lon + CELL / 2),
    })),
  )

  const stations = plotted
    .map((point) => {
      const trueX = x(point.lon)
      const trueY = y(point.lat)
      if (onSheet(point)) {
        return {
          ...point,
          key: point.trek.id,
          px: trueX,
          py: trueY,
          elevation: point.trek.elevationM,
          offSheet: undefined,
          size:
            labelSizes[labelKey(point.trek)] ?? estimateLabel(point.trek),
        }
      }

      const px = clamp(trueX, EDGE_INSET, mapWidth - EDGE_INSET)
      const py = clamp(trueY, EDGE_INSET, mapHeight - EDGE_INSET)
      const offSheet = {
        angle: (Math.atan2(trueY - py, trueX - px) * 180) / Math.PI,
        direction: compass(trueX - px, trueY - py),
        sheet: sheetName(point.lat, point.lon),
      }
      return {
        ...point,
        key: point.trek.id,
        px,
        py,
        elevation: point.trek.elevationM,
        offSheet,
        size:
          labelSizes[labelKey(point.trek, offSheet.sheet)] ??
          estimateLabel(point.trek, offSheet.sheet),
      }
    })
    .sort((a, b) => b.lat - a.lat)

  // The mono figures run about 7pt to a character.
  const cellLabels = cells.map((cell) => ({
    x: cell.left + 4,
    y: cell.top + 3,
    width: cell.number.length * 7,
    height: 14,
  }))
  // Names are placed on the sheet at the layout zoom. They keep their size,
  // so a deeper zoom has room for more of them.
  const placements = placeLabels(
    stations.map((station) => ({
      ...station,
      px: station.px * layoutZoom,
      py: station.py * layoutZoom,
    })),
    { width: sheetWidth, height: sheetHeight },
    cellLabels.map((box) => ({ box, weight: CELL_LABEL_WEIGHT })),
  )
  const unmeasured = stations.filter(
    (station) => !labelSizes[labelKey(station.trek, station.offSheet?.sheet)],
  )

  return (
    <View
      style={{ width: '100%', alignItems: 'center', gap: 8 }}
      onLayout={handleLayout}
    >
      <View
        style={{ width: frameWidth, height: GUTTER_TOP + mapHeight }}
        accessibilityLabel={`Index to sheets, ${degrees(south)} to ${degrees(north)} north, ${degrees(west)} to ${degrees(east)} east`}
      >
        <View
          style={[LATITUDE_GUTTER, { height: mapHeight + 2 * FIGURE_PAD }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {parallels.map((lat) => (
            <Figure key={lat} axis="y" at={y(lat)} zoom={zoom} offset={panY}>
              <Typography
                variant="labelSmall"
                color={theme.colors.onSurfaceVariant}
                style={{ textAlign: 'right' }}
              >
                {degrees(lat)}
              </Typography>
            </Figure>
          ))}
        </View>

        <View
          style={[LONGITUDE_GUTTER, { width: mapWidth + 2 * LONGITUDE_HALF }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {meridians.map((lon) => (
            <Figure key={lon} axis="x" at={x(lon)} zoom={zoom} offset={panX}>
              <Typography
                variant="labelSmall"
                color={theme.colors.onSurfaceVariant}
                style={{ textAlign: 'center' }}
              >
                {degrees(lon)}
              </Typography>
            </Figure>
          ))}
        </View>

        <GestureDetector
          gesture={gestures.gesture}
          // Web only. At the whole sheet the browser keeps the vertical swipe,
          // so the page scrolls over the map. Zoomed in, the map takes it.
          touchAction={layoutZoom > 1 ? 'none' : 'pan-y'}
        >
          <View
            ref={viewportRef}
            style={{
              position: 'absolute',
              left: GUTTER_LEFT,
              top: GUTTER_TOP,
              width: mapWidth,
              height: mapHeight,
              overflow: 'hidden',
              backgroundColor: withAlpha(theme.colors.surface, INDEX_ALPHA),
            }}
          >
            <ZoomLayer
              zoom={zoom}
              panX={panX}
              panY={panY}
              drawnAt={layoutZoom}
              width={sheetWidth}
              height={sheetHeight}
            >
              <Svg width={sheetWidth} height={sheetHeight}>
                {lines.map((line, index) => {
                  const length = Math.ceil(
                    Math.hypot(line.x2 - line.x1, line.y2 - line.y1),
                  )
                  const paint = lampStroke(
                    line.major ? contour.ink : contour.grid,
                  )

                  return (
                    <G
                      // Not keyed by size: a new line draws itself again, and
                      // the frame follows the window height and the zoom.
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
                          strokeDashoffset: withDelay(
                            ink,
                            index * LINE_INTERVAL,
                          ),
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
            </ZoomLayer>

            {/*
              Zoomed in, the neatline scrolls away with the sheet, so the frame
              edge gets a line of its own.
            */}
            {layoutZoom > 1 ? (
              <View
                style={[NEATLINE, { borderColor: contour.ink }]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
            ) : null}

            <Stagger interval={STATION_INTERVAL} delay={drawn}>
              {stations.map((station) => {
                const placement = placements.get(station.key)
                const lit = station.trek.id === shownId

                return (
                  <StationMark
                    key={station.key}
                    x={station.px}
                    y={station.py}
                    zoom={zoom}
                    panX={panX}
                    panY={panY}
                    lit={lit}
                  >
                    <Station
                      trek={station.trek}
                      label={placement && { ...placement, ...station.size }}
                      offSheet={station.offSheet}
                      href={hrefFor(station.trek)}
                      lit={lit}
                      onLight={handleLight}
                    />
                  </StationMark>
                )
              })}
            </Stagger>

            {/*
              Each name is measured here once, unseen, so `placeLabels` works
              from its real size. The stations wait for the frame to draw, so
              the names have their places long before they show.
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
                      handleLabelLayout(
                        labelKey(station.trek, station.offSheet?.sheet),
                        event,
                      )
                    }
                  >
                    <StationLabel
                      trek={station.trek}
                      detail={station.offSheet?.sheet}
                      lit={false}
                    />
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </GestureDetector>
      </View>

      <Row
        justify="space-between"
        align="center"
        gap="sm"
        wrap
        style={{ width: frameWidth }}
      >
        {footer}
        {/*
          A pinch is invisible to a screen reader and out of reach of a mouse
          or a keyboard, so the buttons do everything the fingers do.
        */}
        <Row gap="xs">
          <IconButton
            icon="magnify-minus-outline"
            variant="outlined"
            accessibilityLabel="Zoom out"
            disabled={layoutZoom <= 1}
            onPress={() =>
              zoomAbout(mapWidth / 2, mapHeight / 2, zoom.value / ZOOM_STEP)
            }
          />
          <IconButton
            icon="magnify-plus-outline"
            variant="outlined"
            accessibilityLabel="Zoom in"
            disabled={layoutZoom >= MAX_ZOOM}
            onPress={() =>
              zoomAbout(mapWidth / 2, mapHeight / 2, zoom.value * ZOOM_STEP)
            }
          />
          <IconButton
            icon="fit-to-screen-outline"
            variant="outlined"
            accessibilityLabel="Show the whole sheet"
            disabled={layoutZoom <= 1}
            onPress={() => zoomAbout(0, 0, 1)}
          />
        </Row>
      </Row>
    </View>
  )
}

const LATITUDE_GUTTER: ViewStyle = {
  position: 'absolute',
  left: 0,
  top: GUTTER_TOP - FIGURE_PAD,
  width: GUTTER_LEFT,
  overflow: 'hidden',
}

const LONGITUDE_GUTTER: ViewStyle = {
  position: 'absolute',
  left: GUTTER_LEFT - LONGITUDE_HALF,
  top: 0,
  height: GUTTER_TOP,
  overflow: 'hidden',
}

const NEATLINE: ViewStyle = {
  position: 'absolute',
  inset: 0,
  borderWidth: 1.4,
  pointerEvents: 'none',
}

const STATION_BOX: ViewStyle = {
  position: 'absolute',
  left: 0,
  top: 0,
  width: STATION,
  height: STATION,
}

interface ZoomLayerProps {
  zoom: SharedValue<number>
  panX: SharedValue<number>
  panY: SharedValue<number>
  /** The zoom the layer was drawn at. */
  drawnAt: number
  width: number
  height: number
  children: ReactNode
}

/**
 * The graticule and the sheet numbers, drawn at the layout zoom. While a
 * gesture runs, a transform carries the layer to the live zoom. It is drawn
 * again when the zoom settles, so the lines are sharp at rest.
 */
function ZoomLayer({
  zoom,
  panX,
  panY,
  drawnAt,
  width,
  height,
  children,
}: ZoomLayerProps) {
  // The scale runs about the centre of the layer, so the translate moves the
  // centre back to where a scale about the top left corner puts it.
  const style = useAnimatedStyle(() => {
    const scale = zoom.value / drawnAt
    return {
      transform: [
        { translateX: panX.value - (width / 2) * (1 - scale) },
        { translateY: panY.value - (height / 2) * (1 - scale) },
        { scale },
      ],
    }
  })

  return (
    <Animated.View
      style={[
        { position: 'absolute', left: 0, top: 0, width, height },
        { pointerEvents: 'none' },
        style,
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </Animated.View>
  )
}

interface FigureProps {
  axis: 'x' | 'y'
  /** Where the figure's line falls on the whole sheet, at zoom 1. */
  at: number
  zoom: SharedValue<number>
  /** The pan along the same axis. */
  offset: SharedValue<number>
  children: ReactNode
}

/** A degree figure in a gutter. It stays beside its line as the sheet moves. */
function Figure({ axis, at, zoom, offset, children }: FigureProps) {
  const style = useAnimatedStyle(() => {
    const along = at * zoom.value + offset.value
    return axis === 'x'
      ? { transform: [{ translateX: along }] }
      : { transform: [{ translateY: FIGURE_PAD + along - FIGURE_HALF_HEIGHT }] }
  })

  return (
    <Animated.View
      style={[axis === 'x' ? LONGITUDE_FIGURE : LATITUDE_FIGURE, style]}
    >
      {children}
    </Animated.View>
  )
}

const LATITUDE_FIGURE: ViewStyle = {
  position: 'absolute',
  left: 0,
  top: 0,
  width: GUTTER_LEFT - 6,
}

const LONGITUDE_FIGURE: ViewStyle = {
  position: 'absolute',
  left: 0,
  top: 0,
  width: 2 * LONGITUDE_HALF,
}

interface StationMarkProps {
  /** The station's point on the whole sheet, at zoom 1. */
  x: number
  y: number
  zoom: SharedValue<number>
  panX: SharedValue<number>
  panY: SharedValue<number>
  /** A lit station sits above the names it covers. */
  lit: boolean
  children: ReactNode
}

/**
 * The 44pt box of a station, kept on its point as the sheet zooms and pans.
 * Android hit-tests only inside a parent's bounds, so the box itself moves,
 * not a child inside a box of zero size.
 */
function StationMark({
  x,
  y,
  zoom,
  panX,
  panY,
  lit,
  children,
}: StationMarkProps) {
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x * zoom.value + panX.value - STATION / 2 },
      { translateY: y * zoom.value + panY.value - STATION / 2 },
    ],
  }))

  return (
    <Animated.View style={[STATION_BOX, { zIndex: lit ? 1 : 0 }, style]}>
      {children}
    </Animated.View>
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
function labelKey(trek: EnrichedTrek, detail?: string) {
  return `${trek.name}|${trek.elevationM}|${detail ?? ''}|${trek.features.includes('summit')}`
}

/** The way from the frame to an off-sheet trek, as `north` or `south-west`. */
function compass(dx: number, dy: number) {
  const northSouth = dy < -1 ? 'north' : dy > 1 ? 'south' : ''
  const eastWest = dx > 1 ? 'east' : dx < -1 ? 'west' : ''
  return [northSouth, eastWest].filter(Boolean).join('-')
}

interface OffSheet {
  /** The way to the trek, in degrees clockwise from east. */
  angle: number
  direction: string
  /** The sheet that holds the trek, as `46 H/14`. */
  sheet: string
}

interface StationProps {
  trek: EnrichedTrek
  label?: PlacedLabel & Size
  /** Set when the trek lies past the frame edge. */
  offSheet?: OffSheet
  href: Href
  lit: boolean
  onLight?: (id: string | null) => void
}

/**
 * One plotted trek: the symbol, the name and the spot height.
 *
 * The control is the 44pt box around the symbol. The name hangs outside it,
 * wherever `placeLabels` put it. On web the name is inside the link, so it
 * takes a click too. Native hit-tests only inside the box, so there the
 * symbol is the target.
 *
 * A name with no free place shows only while the station is lit. Its
 * `StationMark` lifts it above the names it covers.
 */
function Station({
  trek,
  label,
  offSheet,
  href,
  lit,
  onLight,
}: StationProps) {
  const isSummit = trek.features.includes('summit')
  const accessibilityLabel = offSheet
    ? `${trek.name}, ${trek.elevationM} metres, off the sheet to the ${offSheet.direction}, on sheet ${offSheet.sheet}`
    : `${trek.name}, ${trek.elevationM} metres`

  return (
    <LinkPressable
      href={href}
      accessibilityLabel={accessibilityLabel}
      style={{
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
          {offSheet ? (
            <OffSheetSymbol angle={offSheet.angle} />
          ) : (
            <StationSymbol summit={isSummit} />
          )}
        </Motion.View>
      </Stagger>
      {label && (!label.hidden || lit) ? (
        <View
          style={{
            position: 'absolute',
            left: STATION / 2 + label.x,
            top: STATION / 2 + label.y,
            width: label.width,
          }}
        >
          <StationLabel
            trek={trek}
            detail={offSheet?.sheet}
            lit={lit}
            align={label.align}
          />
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
  detail,
  lit,
  align = 'flex-start',
}: {
  trek: EnrichedTrek
  /** A line under the spot height, such as the sheet of an off-sheet trek. */
  detail?: string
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
        {spotHeight(trek)}
      </Typography>
      {detail ? (
        <Typography
          variant="labelSmall"
          color={theme.colors.onSurfaceVariant}
        >
          {detail}
        </Typography>
      ) : null}
    </View>
  )
}

/** The mark for a trek past the frame edge: an arrow that points to it. */
function OffSheetSymbol({ angle }: { angle: number }) {
  const contour = useContour()

  return (
    <Svg width={SYMBOL} height={SYMBOL} viewBox="0 0 18 18">
      <G transform={`rotate(${angle} 9 9)`}>
        <Line
          x1={2}
          y1={9}
          x2={11}
          y2={9}
          stroke={contour.line}
          strokeWidth={1.5}
        />
        <Polygon points="16,9 10,4.5 10,13.5" fill={contour.line} />
      </G>
    </Svg>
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
