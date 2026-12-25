import { useSyncExternalStore } from 'react'
import type { ChosenPlace } from './chosenPlace'
import { currentPosition, openSettingsIfBlocked } from './position'
import { forgetPlace, loadPlace, savePlace } from './savedPlace'

/** A position in decimal degrees. */
export interface Point {
  lat: number
  lon: number
}

/** Where the reader is, as far as the app knows. */
export type Here =
  | { status: 'unknown' }
  | { status: 'finding' }
  /** `place` names a place the reader chose. A fix of the device has none. */
  | { status: 'found'; at: Point; place?: string }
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

function placeHere({ name, lat, lon }: ChosenPlace): Here {
  return { status: 'found', at: { lat, lon }, place: name }
}

const saved = loadPlace()
let here: Here = saved ? placeHere(saved) : UNKNOWN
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

let asking: Promise<Fix['status']> | undefined

/** Goes up with each chosen place, so a fix that comes later can't replace it. */
let choices = 0

/**
 * Asks the device for the reader's position, once in a session, or again
 * with `again`. A chosen place counts as a position. A fix stays in memory:
 * the app doesn't save it or send it anywhere.
 */
export function findHere({ again = false } = {}): Promise<Fix['status']> {
  if (asking) return asking
  if (here.status === 'found' && !again) return Promise.resolve('found')
  const request: Promise<Fix['status']> = ask().finally(() => {
    if (asking === request) asking = undefined
  })
  asking = request
  return request
}

/**
 * A new fix keeps the old one on the page while it comes, so the plates of
 * the `near` order don't fall back to the data order. A new fix that fails
 * keeps the old one, but a refusal removes it. A chosen place counts as the
 * old one, and the device copy goes when a fix or a refusal replaces it.
 */
async function ask(): Promise<Fix['status']> {
  const choicesBefore = choices
  const last = here.status === 'found' ? here : undefined
  if (!last) update({ status: 'finding' })
  let fix: Fix
  try {
    fix = await currentPosition(FIX_OPTIONS)
  } catch {
    fix = { status: 'failed' }
  }
  if (choices !== choicesBefore) return 'found'
  const next = last && fix.status === 'failed' ? last : fix
  if (last?.place && next !== last) forgetPlace()
  update(next)
  return fix.status
}

/** The start the reader chose by name. It stays on the device. */
export function choosePlace(place: ChosenPlace) {
  choices += 1
  asking = undefined
  savePlace(place)
  update(placeHere(place))
}

/**
 * "Use my location": asks the device for the position, or for a new
 * one. After a refusal that the system remembers, it opens the settings of
 * the app. The answer is `failed` also when an older position stays.
 */
export async function locate(): Promise<Fix['status']> {
  if (here.status === 'denied') {
    const opened = await openSettingsIfBlocked().catch(() => false)
    if (opened) return 'denied'
  }
  return findHere({ again: true })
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
