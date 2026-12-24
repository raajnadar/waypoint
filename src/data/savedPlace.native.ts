import { File, Paths } from 'expo-file-system'
import { parsePlace, type ChosenPlace } from './chosenPlace'

/** The system never clears the document directory, unlike the cache. */
const FILE = new File(Paths.document, 'place.json')

/** The place the reader chose, or `null`. A sync read, for the first frame. */
export function loadPlace(): ChosenPlace | null {
  try {
    return FILE.exists ? parsePlace(FILE.textSync()) : null
  } catch {
    return null
  }
}

/** A place that can't be written is lost at the next start, and no more. */
export function savePlace(place: ChosenPlace) {
  try {
    if (!FILE.exists) FILE.create()
    FILE.writeSync(JSON.stringify(place))
  } catch {}
}

export function forgetPlace() {
  try {
    if (FILE.exists) FILE.delete()
  } catch {}
}
