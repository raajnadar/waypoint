import { parsePlace, type ChosenPlace } from './chosenPlace'

const KEY = 'waypoint.place'

/**
 * The place the reader chose, or `null`. `localStorage` throws in a private
 * window of some browsers, and doesn't exist while the static export renders.
 */
export function loadPlace(): ChosenPlace | null {
  try {
    return parsePlace(globalThis.localStorage?.getItem(KEY))
  } catch {
    return null
  }
}

export function savePlace(place: ChosenPlace) {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(place))
  } catch {}
}

export function forgetPlace() {
  try {
    globalThis.localStorage?.removeItem(KEY)
  } catch {}
}
