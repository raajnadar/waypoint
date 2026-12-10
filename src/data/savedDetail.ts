const KEY = 'waypoint.detail-level'

/**
 * The detail level the reader chose, or `null` when they chose none.
 * `localStorage` throws in a private window of some browsers, and doesn't
 * exist while the static export renders.
 */
export function loadDetail(): string | null {
  try {
    return globalThis.localStorage?.getItem(KEY) ?? null
  } catch {
    return null
  }
}

/** A level that can't be written is lost at the next visit, and no more. */
export function saveDetail(level: string) {
  try {
    globalThis.localStorage?.setItem(KEY, level)
  } catch {}
}
