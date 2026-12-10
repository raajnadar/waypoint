import { useSyncExternalStore } from 'react'
import { loadDetail, saveDetail } from './savedDetail'

/**
 * How much of the survey a page shows. `simple` shows the figures a first
 * trek needs, in plain words. `full` shows all of them.
 */
export type DetailLevel = 'simple' | 'full'

export const DETAIL_LEVELS: readonly DetailLevel[] = ['simple', 'full']

/**
 * The level of a reader who chose none. The static export renders it too, so
 * a reader who chose `full` sees the page change one time after a direct load.
 */
const DEFAULT_LEVEL: DetailLevel = 'simple'

let level: DetailLevel | undefined
const listeners = new Set<() => void>()

// Not at module load: the static export has no storage to read.
function currentLevel() {
  if (level === undefined) {
    const saved = loadDetail()
    level = DETAIL_LEVELS.find((entry) => entry === saved) ?? DEFAULT_LEVEL
  }
  return level
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function setDetailLevel(next: DetailLevel) {
  level = next
  saveDetail(next)
  listeners.forEach((listener) => listener())
}

/**
 * The detail level the reader chose. While a static web page hydrates, it is
 * the default, because the first client render must repeat the server HTML.
 */
export function useDetailLevel() {
  return useSyncExternalStore(subscribe, currentLevel, () => DEFAULT_LEVEL)
}
