import { useEffect, useState } from 'react'
import { Platform } from 'react-native'
import type { Point } from './here'
import { USER_AGENT } from './wikipedia'

/**
 * Photon finds places in OpenStreetMap data as the reader types. It needs no
 * key. Open-Meteo, which serves the forecast, missed common names such as
 * "Lonavala" and "Swargate".
 */
const ENDPOINT = 'https://photon.komoot.io/api/'

export const PLACE_SOURCE_URL = 'https://photon.komoot.io'
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright'

/** Photon matches from the second letter, but one letter matches too much. */
export const MIN_QUERY_LENGTH = 2

/** Photon returns the same place more than once: a stop, a road, an area. */
const FETCH_COUNT = 10

const TIMEOUT_MS = 10 * 1000

/**
 * Photon answers 403 to `okhttp`, the client name that Android sends by
 * default. A browser sends its own name, and there a header of ours would only
 * add a CORS preflight.
 */
const HEADERS = Platform.OS === 'web' ? undefined : { 'User-Agent': USER_AGENT }

export interface FoundPlace extends Point {
  /** Unique in one list of results. */
  key: string
  name: string
  /** The city, the state and the country, where they aren't the name. */
  region: string
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] }
  properties: {
    osm_type?: string
    osm_id?: number
    name?: string
    district?: string
    city?: string
    county?: string
    state?: string
    country?: string
  }
}

function toPlace({ geometry, properties }: PhotonFeature): FoundPlace | null {
  const { name, city, county, state, country } = properties
  if (!name) return null
  const [lon, lat] = geometry.coordinates
  const region = [city ?? county, state, country]
    .filter((part) => part && part !== name)
    .join(', ')
  return {
    key: `${properties.osm_type}${properties.osm_id}`,
    name,
    region,
    lat,
    lon,
  }
}

export async function searchPlaces(query: string, signal: AbortSignal) {
  const params = new URLSearchParams({
    q: query,
    limit: String(FETCH_COUNT),
    lang: 'en',
  })
  const response = await fetch(`${ENDPOINT}?${params}`, {
    signal,
    headers: HEADERS,
  })
  if (!response.ok) throw new Error(`Photon answered ${response.status}`)
  const { features } = (await response.json()) as {
    features: PhotonFeature[]
  }

  const seen = new Set<string>()
  const places: FoundPlace[] = []
  for (const feature of features) {
    const place = toPlace(feature)
    if (!place) continue
    const label = `${place.name}|${place.region}`
    if (seen.has(label)) continue
    seen.add(label)
    places.push(place)
  }
  return places
}

export type PlaceSearch =
  | { status: 'idle' }
  /** `places` answer the query before. They show until the new answer comes. */
  | { status: 'searching'; places: FoundPlace[] }
  | { status: 'done'; places: FoundPlace[] }
  | { status: 'failed' }

const IDLE: PlaceSearch = { status: 'idle' }

/**
 * The places that match `query`. A new query cancels the request of the one
 * before, so an old answer never replaces a newer one.
 */
export function usePlaceSearch(query: string): PlaceSearch {
  const [answer, setAnswer] = useState<{ query: string; search: PlaceSearch }>({
    query: '',
    search: IDLE,
  })
  const tooShort = query.length < MIN_QUERY_LENGTH

  useEffect(() => {
    if (tooShort) return
    let cancelled = false
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    searchPlaces(query, controller.signal)
      .then(
        (places) => ({ status: 'done', places }) as const,
        () => ({ status: 'failed' }) as const,
      )
      .then((search) => {
        if (!cancelled) setAnswer({ query, search })
      })
      .finally(() => clearTimeout(timer))
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [query, tooShort])

  if (tooShort) return IDLE
  if (answer.query === query) return answer.search
  const { search } = answer
  return {
    status: 'searching',
    places: search.status === 'done' ? search.places : [],
  }
}
