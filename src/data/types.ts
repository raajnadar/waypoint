import type { ReportField } from './reportRules'

export type Difficulty = 'easy' | 'moderate' | 'hard'
export type Season = 'monsoon' | 'winter' | 'summer'

/**
 * Drinking water after you leave the base village: all year, only part of
 * the year, or none, so you carry all of it.
 */
export type Water = 'all-year' | 'seasonal' | 'none'

export type TransitMode = 'train' | 'bus' | 'jeep' | 'auto' | 'taxi' | 'walk'

/** One leg of the trip to the base village without a car. */
export interface TransitLeg {
  /** The usual way first. A `jeep` can be shared or hired. */
  modes: TransitMode[]
  /** Absent on a train leg: a line has many stations to board at. */
  from?: string
  to: string
  /** One way, as the range the sources give: `[min, max]`. */
  hours?: [number, number]
  note?: string
}

/** How to reach the base village by train, bus or jeep. */
export interface Transit {
  /**
   * In order. The last leg ends at the base village, unless no source
   * covers the end of the trip. Then `note` says so.
   */
  legs: TransitLeg[]
  /** Another way in, or a warning. */
  note?: string
}

/** A railway station and its position in decimal degrees. */
export interface Station {
  name: string
  lat: number
  lon: number
}

/** One way up a trek, from its base village to the top. */
export interface Route {
  /** Unique within its trek. The detail URL carries it as `?route=`. */
  id: string
  name: string
  baseVillage: string
  baseLat: number
  baseLon: number
  /** From the Copernicus 90 m terrain model at the village, to 10 m. */
  baseElevationM: number
  /**
   * Where a traveller leaves the train, not always the nearest station on the
   * map. Absent in a hosted or saved copy from before the field existed.
   */
  station?: Station
  /** One way. Absent when no source states it. */
  distanceKm?: number
  /** One way, as the range the sources give: `[min, max]`. */
  ascentHours: [number, number]
  difficulty: Difficulty
  water: Water
  note?: string
  /**
   * Absent in a hosted or saved copy from before the field existed. A build
   * reads the hosted file, so the field shows there only after a deploy.
   */
  transit?: Transit
  /** Fields with one source, sources that disagree, or no source. */
  verify?: string[]
}

/** A trek as authored in treks.json. Editorial data we own. */
export interface Trek {
  id: string
  name: string
  /** The name in Marathi, in Devanagari. */
  nameMr: string
  subtitle: string
  /** Wikipedia page title used to enrich this entry. */
  wikiTitle: string
  district: string
  elevationM: number
  /** Summit position in decimal degrees. */
  lat: number
  lon: number
  season: Season[]
  features: string[]
  note: string
  /** The usual route first. Never empty. */
  routes: Route[]
  /** Where the route data comes from. */
  sources: string[]
  /** Fields with one source, sources that disagree, or no source. */
  verify?: string[]
}

/** Facts fetched from Wikipedia for one trek. */
export interface TrekEnrichment {
  /** A `data:` URI, or a `file:` URI for a photo saved on the device. */
  imageUrl?: string
  /** The Wikimedia URL of the photo. A saved photo with the same URL is reused. */
  imageSource?: string
  imageWidth?: number
  imageHeight?: number
  extract?: string
}

/** A trek merged with whatever enrichment succeeded. */
export interface EnrichedTrek extends Trek {
  enrichment?: TrekEnrichment
}

/** The treks and their Wikipedia facts, keyed by wiki title. */
export interface TrekData {
  treks: Trek[]
  enrichment: Record<string, TrekEnrichment>
}

/** The last copy of the data that came from the network, kept for offline use. */
export interface SavedSheet extends TrekData {
  /** The hosted file the treks came from. A different URL is a different data shape. */
  source: string
  /** ISO time of the fetch. */
  savedAt: string
}

/** The report field of each name that `verify` can hold. */
const VERIFY_FIELD: Partial<Record<string, ReportField>> = {
  water: 'water',
  distanceKm: 'distance',
  ascentHours: 'time',
  elevationM: 'height',
  difficulty: 'grade',
  transit: 'transport',
  lat: 'position',
  lon: 'position',
}

/** The details of this route that have no second source. */
export function unconfirmedFields(trek: Trek, route: Route) {
  const names = [...(trek.verify ?? []), ...(route.verify ?? [])]
  return new Set(names.flatMap((name) => VERIFY_FIELD[name] ?? []))
}

/** Where the summit sits. */
export function position(trek: Trek) {
  return { lat: trek.lat, lon: trek.lon }
}

/** The route with this id, or the usual route when no route matches. */
export function routeById(trek: Trek, id: string | undefined) {
  return trek.routes.find((route) => route.id === id) ?? trek.routes[0]
}

/** Total climb from the base village to the summit, in metres. */
export function elevationGain(trek: Trek, route: Route) {
  return trek.elevationM - route.baseElevationM
}

/**
 * Average gradient of the ascent, as a percentage. Undefined when no source
 * gives the distance.
 */
export function gradient(trek: Trek, route: Route) {
  if (route.distanceKm === undefined) return undefined
  return (elevationGain(trek, route) / (route.distanceKm * 1000)) * 100
}

/** An ascent range as text: `45 min`, `2–3 h`, `45 min–1.5 h`. */
export function formatHours([min, max]: [number, number]) {
  const part = (hours: number) =>
    hours < 1 ? `${Math.round(hours * 60)} min` : `${hours} h`

  if (min === max) return part(max)
  if (max < 1) return `${Math.round(min * 60)}–${Math.round(max * 60)} min`
  if (min < 1) return `${part(min)}–${part(max)}`
  return `${min}–${max} h`
}

/**
 * The trekking seasons of the Sahyadri, by month from January. The monsoon
 * runs from June to September. Trek sources count the cool, green months
 * after it, October to February, as winter.
 */
const SEASON_BY_MONTH: readonly Season[] = [
  'winter',
  'winter',
  'summer',
  'summer',
  'summer',
  'monsoon',
  'monsoon',
  'monsoon',
  'monsoon',
  'winter',
  'winter',
  'winter',
]

/** India Standard Time, UTC+5:30. India has no daylight saving time. */
export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000

/**
 * The season in Maharashtra at this moment. It reads the month in India, not
 * on the device, because the season belongs to the hills, not to the reader.
 */
export function seasonAt(date: Date): Season {
  const month = new Date(date.getTime() + IST_OFFSET_MS).getUTCMonth()
  return SEASON_BY_MONTH[month]
}

export type SeasonMark = 'in-season' | 'off-season'

/**
 * The season mark of each trek, by id. A mark on every plate says nothing,
 * and in winter almost every trek is in season. So only the smaller group
 * gets a mark: the treks off season when most are in season, else the
 * treks in season.
 */
export function seasonMarks(treks: Trek[], season: Season) {
  const isIn = (trek: Trek) => trek.season.includes(season)
  const markOff = treks.filter(isIn).length * 2 > treks.length
  const marks = new Map<string, SeasonMark>()

  for (const trek of treks) {
    if (markOff && !isIn(trek)) marks.set(trek.id, 'off-season')
    if (!markOff && isIn(trek)) marks.set(trek.id, 'in-season')
  }
  return marks
}

export const WATER_LABEL: Record<Water, string> = {
  'all-year': 'All year',
  seasonal: 'Seasonal',
  none: 'None',
}

/** `monsoon` as `Monsoon`, for a value that starts a line. */
export function capitalise(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * What a trekker meets on the trail, the hardest first, so a short list
 * keeps the features that need care. `summit` and `fort` aren't here: they
 * name the kind of place, and the map symbol shows it.
 */
const TRAIL_FEATURES: readonly (readonly [feature: string, label: string])[] = [
  ['rock-patch', 'Rock patch'],
  ['ladders', 'Ladders'],
  ['cliff', 'Cliff'],
  ['pinnacle', 'Pinnacle'],
  ['steps', 'Steps'],
  ['caves', 'Caves'],
  ['forest', 'Forest'],
  ['waterfall', 'Waterfall'],
  ['lake', 'Lake'],
  ['cistern', 'Cistern'],
  ['plateau', 'Plateau'],
  ['temple', 'Temple'],
  ['gate', 'Gate'],
  ['bastion', 'Bastion'],
  ['balekilla', 'Balekilla'],
  ['machi', 'Machi'],
  ['inscription', 'Inscription'],
  ['battlefield', 'Battlefield'],
  ['memorial', 'Memorial'],
]

/** The labels of the trail features of a trek, the hardest first. */
export function trailFeatures(trek: Trek) {
  return TRAIL_FEATURES.filter(([feature]) =>
    trek.features.includes(feature),
  ).map(([, label]) => label)
}
