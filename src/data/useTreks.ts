import { useMemo, useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import bundled from '../../public/api/v2/treks.json'
import { SAVED_AT_HEADER } from '../offline/serviceWorker'
import { loadSavedSheet, saveSheet } from './savedSheet'
import { SITE_URL } from './site'
import type {
  EnrichedTrek,
  SavedSheet,
  Trek,
  TrekData,
  TrekEnrichment,
} from './types'
import { fetchEnrichment } from './wikipedia'

/**
 * The GitHub Pages copy of `public/api/v2/treks.json`. v2 moved the trail
 * fields into `routes`. A build that shipped with v1 still reads v1, so that
 * file stays as it is.
 *
 * The web dev server reads the copy that Metro serves from `public/`, so an
 * edit to the file shows before a deploy.
 */
const TREKS_URL =
  __DEV__ && Platform.OS === 'web'
    ? '/api/v2/treks.json'
    : `${SITE_URL}/api/v2/treks.json`

/**
 * The treks in this build. The static export reads these too: one deploy
 * publishes the JSON and the pages together, so the two never disagree.
 */
export const BUNDLED_TREKS = bundled.treks as Trek[]

interface Sheet extends TrekData {
  /** Set when the network failed and the data is the saved copy of this time. */
  savedAt?: string
}

/** True when every record has at least one route, as the screens assume. */
function hasRoutes(treks: unknown): treks is Trek[] {
  return (
    Array.isArray(treks) &&
    treks.every((trek) => Array.isArray(trek?.routes) && trek.routes.length > 0)
  )
}

interface HostedTreks {
  treks: Trek[]
  /** Set when the web service worker served its cached copy. */
  savedAt?: string
}

/**
 * The hosted file, so an edit pushed to `main` reaches a native build without
 * a new release. Null for a failed or malformed answer.
 */
async function fetchTreks(): Promise<HostedTreks | null> {
  try {
    const response = await fetch(TREKS_URL)
    if (!response.ok) return null

    const body = await response.json()
    if (!hasRoutes(body?.treks)) return null
    return {
      treks: body.treks,
      savedAt: response.headers.get(SAVED_AT_HEADER) ?? undefined,
    }
  } catch {
    return null
  }
}

/** The saved sheet, when this build can read it. */
async function readSavedSheet() {
  const saved = await loadSavedSheet()
  return saved?.source === TREKS_URL && hasRoutes(saved.treks) ? saved : null
}

/**
 * The fresh facts of each trek, with the saved facts where the network gave
 * none. A photo that failed to download keeps the saved photo.
 */
function mergeEnrichment(
  treks: Trek[],
  fresh: Record<string, TrekEnrichment>,
  saved: Record<string, TrekEnrichment> = {},
) {
  return Object.fromEntries(
    treks.flatMap(({ wikiTitle }) => {
      const now = fresh[wikiTitle]
      const before = saved[wikiTitle]
      if (!now) return before ? [[wikiTitle, before]] : []

      const extract = now.extract ?? before?.extract
      if (now.imageUrl || !before?.imageUrl) {
        return [[wikiTitle, { ...now, extract }]]
      }
      const { imageUrl, imageSource, imageWidth, imageHeight } = before
      return [
        [
          wikiTitle,
          { ...now, imageUrl, imageSource, imageWidth, imageHeight, extract },
        ],
      ]
    }),
  )
}

/**
 * Shows the saved sheet at once through `show`, then fetches the hosted data
 * and the Wikipedia facts. Only data from the network replaces the saved
 * sheet, so a trip with no signal keeps the last good copy.
 */
async function loadSheet(show: (sheet: Sheet) => void): Promise<Sheet> {
  const saved = await readSavedSheet()
  if (saved) show({ treks: saved.treks, enrichment: saved.enrichment })

  const hosted = await fetchTreks()
  const treks = hosted?.treks ?? saved?.treks ?? BUNDLED_TREKS
  const fresh = await fetchEnrichment(
    treks.map((trek) => trek.wikiTitle),
    saved?.enrichment,
  )
  const enrichment = mergeEnrichment(treks, fresh, saved?.enrichment)

  if (!hosted || hosted.savedAt) {
    return { treks, enrichment, savedAt: hosted?.savedAt ?? saved?.savedAt }
  }

  const sheet: SavedSheet = {
    treks,
    enrichment,
    source: TREKS_URL,
    savedAt: new Date().toISOString(),
  }
  // Only these two fields: a `savedAt` on the result marks the data offline.
  const shown = await saveSheet(sheet)
  return { treks: shown.treks, enrichment: shown.enrichment }
}

/**
 * The data of this app session. Wikimedia answers 429 when several screens
 * request the same pages together, so one load serves every screen. It is
 * never cancelled: a screen that unmounts must not leave the others with a
 * failed load.
 */
let current: Sheet | null = null
let started = false
const listeners = new Set<() => void>()

function publish(sheet: Sheet) {
  current = sheet
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!started) {
    started = true
    loadSheet(publish).then(publish, () =>
      publish(current ?? { treks: BUNDLED_TREKS, enrichment: {} }),
    )
  }
  return () => {
    listeners.delete(listener)
  }
}

const getSnapshot = () => current
// The static export renders the bundled treks, so hydration starts there too.
const getServerSnapshot = () => null

interface TreksState {
  treks: EnrichedTrek[]
  /** True until the saved sheet or the first load arrives. */
  loading: boolean
  /** Set when the network failed and the data is the saved copy of this time. */
  savedAt?: string
}

/**
 * Every trek, merged with Wikipedia photos and extracts once they arrive.
 * The list renders at once from the bundled dataset, so a slow or failed
 * network never blocks the screen.
 */
export function useTreks(): TreksState {
  const sheet = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  const treks = useMemo(
    () =>
      (sheet?.treks ?? BUNDLED_TREKS).map((trek) => ({
        ...trek,
        enrichment: sheet?.enrichment[trek.wikiTitle],
      })),
    [sheet],
  )

  return { treks, loading: sheet === null, savedAt: sheet?.savedAt }
}

/** One trek by id, with the same enrichment the list uses. */
export function useTrek(id: string | undefined) {
  const { treks, loading } = useTreks()
  return { trek: treks.find((trek) => trek.id === id), loading }
}
