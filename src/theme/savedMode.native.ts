import type { ThemeMode } from '@rootnative/core'
import { File, Paths } from 'expo-file-system'

const MODES: readonly ThemeMode[] = ['system', 'light', 'dark']

/** The system never clears the document directory, unlike the cache. */
const FILE = new File(Paths.document, 'theme-mode.txt')

/**
 * The mode the reader chose, or `null` when they chose none. A sync read, so
 * the first frame already has the mode and no wrong sheet flashes.
 */
export function loadMode(): ThemeMode | null {
  try {
    if (!FILE.exists) return null
    const mode = FILE.textSync().trim() as ThemeMode
    return MODES.includes(mode) ? mode : null
  } catch {
    return null
  }
}

/** A mode that can't be written is lost at the next start, and no more. */
export function saveMode(mode: ThemeMode) {
  try {
    if (!FILE.exists) FILE.create()
    FILE.writeSync(mode)
  } catch {}
}
