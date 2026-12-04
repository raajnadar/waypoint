import type { ThemeMode } from '@rootnative/core'

const MODES: readonly ThemeMode[] = ['system', 'light', 'dark']

const KEY = 'waypoint.theme-mode'

/**
 * The mode the reader chose, or `null` when they chose none. `localStorage`
 * throws in a private window of some browsers, and doesn't exist while the
 * static export renders.
 */
export function loadMode(): ThemeMode | null {
  try {
    const mode = globalThis.localStorage?.getItem(KEY) as ThemeMode | null
    return mode && MODES.includes(mode) ? mode : null
  } catch {
    return null
  }
}

/** A mode that can't be written is lost at the next visit, and no more. */
export function saveMode(mode: ThemeMode) {
  try {
    globalThis.localStorage?.setItem(KEY, mode)
  } catch {}
}
