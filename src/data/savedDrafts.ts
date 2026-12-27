const KEY = 'waypoint.reports'

/**
 * The unsent reports as JSON, or `null`. `localStorage` throws in a private
 * window of some browsers.
 */
export function readDrafts(): string | null {
  try {
    return globalThis.localStorage?.getItem(KEY) ?? null
  } catch {
    return null
  }
}

export function writeDrafts(text: string) {
  try {
    globalThis.localStorage?.setItem(KEY, text)
  } catch {}
}
