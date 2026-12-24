import { useSyncExternalStore } from 'react'
import { currentPosition, openSettingsIfBlocked } from './position'

/** A position in decimal degrees. */
export interface Point {
  lat: number
  lon: number
}

/** Where the reader is, as far as the app knows. */
export type Here =
  | { status: 'unknown' }
  | { status: 'finding' }
  | { status: 'found'; at: Point }
  /** The reader or the system refused the location permission. */
  | { status: 'denied' }
  /** No location service, or no fix in time. */
  | { status: 'failed' }

export type Fix = Extract<Here, { status: 'found' | 'denied' | 'failed' }>

export interface FixOptions {
  /** How long to wait for a fix after the permission. */
  timeoutMs: number
  /** An older fix than this isn't good enough. */
  maxAgeMs: number
}

/** A fix indoors can take a long time. The sort waits no longer than this. */
const FIX_OPTIONS: FixOptions = { timeoutMs: 15_000, maxAgeMs: 10 * 60_000 }

const UNKNOWN: Here = { status: 'unknown' }

let here: Here = UNKNOWN
const listeners = new Set<() => void>()

function update(next: Here) {
  here = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

let asking: Promise<void> | undefined

/**
 * Asks for the reader's position, once in a session, or again with `again`.
 * The position stays in memory: the app doesn't save it or send it anywhere.
 */
export function findHere({ again = false } = {}) {
  if (asking) return asking
  if (here.status === 'found' && !again) return Promise.resolve()
  asking = ask().finally(() => {
    asking = undefined
  })
  return asking
}

/**
 * A new fix keeps the old one on the page while it comes, so the plates of
 * the `near` order don't fall back to the data order. A new fix that fails
 * keeps the old one, but a refusal removes it.
 */
async function ask() {
  const last = here.status === 'found' ? here : undefined
  if (!last) update({ status: 'finding' })
  let fix: Fix
  try {
    fix = await currentPosition(FIX_OPTIONS)
  } catch {
    fix = { status: 'failed' }
  }
  update(last && fix.status === 'failed' ? last : fix)
}

/**
 * The location button: asks for the position, or for a new one. After a
 * refusal that the system remembers, it opens the settings of the app.
 */
export async function locate() {
  if (here.status === 'denied') {
    const opened = await openSettingsIfBlocked().catch(() => false)
    if (opened) return
  }
  await findHere({ again: true })
}

/** The reader's position. The static export and the first render don't know it. */
export function useHere() {
  return useSyncExternalStore(
    subscribe,
    () => here,
    () => UNKNOWN,
  )
}

const EARTH_RADIUS_KM = 6371

/** The distance in a straight line, by the haversine formula. */
export function distanceKm(from: Point, to: Point) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180
  const dLat = radians(to.lat - from.lat)
  const dLon = radians(to.lon - from.lon)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(from.lat)) *
      Math.cos(radians(to.lat)) *
      Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a))
}
