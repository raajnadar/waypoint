import { File, Paths } from 'expo-file-system'

/** The system never clears the document directory, unlike the cache. */
const FILE = new File(Paths.document, 'reports.json')

/** The unsent reports as JSON, or `null`. */
export function readDrafts(): string | null {
  try {
    return FILE.exists ? FILE.textSync() : null
  } catch {
    return null
  }
}

/** Drafts that can't be written are lost at the next start, and no more. */
export function writeDrafts(text: string) {
  try {
    if (!FILE.exists) FILE.create()
    FILE.writeSync(text)
  } catch {}
}
