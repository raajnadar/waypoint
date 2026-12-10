import { File, Paths } from 'expo-file-system'

/** The system never clears the document directory, unlike the cache. */
const FILE = new File(Paths.document, 'detail-level.txt')

/**
 * The detail level the reader chose, or `null` when they chose none. A sync
 * read, so the first frame already has the level and no plate changes size.
 */
export function loadDetail(): string | null {
  try {
    return FILE.exists ? FILE.textSync().trim() : null
  } catch {
    return null
  }
}

/** A level that can't be written is lost at the next start, and no more. */
export function saveDetail(level: string) {
  try {
    if (!FILE.exists) FILE.create()
    FILE.writeSync(level)
  } catch {}
}
