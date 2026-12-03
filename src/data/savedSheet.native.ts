import { Directory, File, Paths } from 'expo-file-system'
import type { SavedSheet, TrekData, TrekEnrichment } from './types'

/** The system never clears the document directory, unlike the cache. */
const ROOT = new Directory(Paths.document, 'saved-sheet')
const PHOTOS = new Directory(ROOT, 'photos')
const INDEX_NAME = 'sheet.json'

/**
 * The index keeps a photo as a file name in `PHOTOS`, not as a URI. iOS can
 * move the app container on an update, and a stored absolute path then
 * points at nothing.
 */
type StoredEnrichment = Omit<TrekEnrichment, 'imageUrl'> & {
  imageFile?: string
}

interface StoredSheet extends Omit<SavedSheet, 'enrichment'> {
  enrichment: Record<string, StoredEnrichment>
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

/**
 * FNV-1a of the Wikimedia URL. A new photo must get a new file name, because
 * the native image cache keys on the URI and shows the old photo otherwise.
 */
function fileKey(text: string) {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

/** The photo as a file in `PHOTOS`. Undefined when it can't be written. */
async function savePhoto(imageUrl: string, key: string) {
  if (imageUrl.startsWith(PHOTOS.uri)) return new File(imageUrl)

  const match = /^data:([^;,]+);base64,(.+)$/.exec(imageUrl)
  const extension = match && EXTENSIONS[match[1]]
  if (!match || !extension) return undefined

  try {
    const file = new File(PHOTOS, `${fileKey(key)}.${extension}`)
    if (!file.exists) await file.write(match[2], { encoding: 'base64' })
    return file
  } catch {
    return undefined
  }
}

export async function loadSavedSheet(): Promise<SavedSheet | null> {
  try {
    const index = new File(ROOT, INDEX_NAME)
    if (!index.exists) return null

    const stored: StoredSheet = JSON.parse(await index.text())
    const enrichment = Object.fromEntries(
      Object.entries(stored.enrichment ?? {}).map(
        ([title, { imageFile, ...entry }]) => {
          const photo = imageFile ? new File(PHOTOS, imageFile) : undefined
          return [
            title,
            { ...entry, imageUrl: photo?.exists ? photo.uri : undefined },
          ]
        },
      ),
    )
    return { ...stored, enrichment }
  } catch {
    return null
  }
}

/**
 * Writes the sheet to disk and returns it with each photo as a `file:` URI.
 * The `data:` URIs then leave JS memory, and the native loader reads the
 * photos from disk. A photo that can't be written keeps its `data:` URI.
 */
export async function saveSheet(sheet: SavedSheet): Promise<TrekData> {
  try {
    PHOTOS.create({ intermediates: true, idempotent: true })

    const entries = await Promise.all(
      Object.entries(sheet.enrichment).map(async ([title, entry]) => {
        const { imageUrl, ...rest } = entry
        const photo = imageUrl
          ? await savePhoto(imageUrl, entry.imageSource ?? title)
          : undefined
        const stored: StoredEnrichment = { ...rest, imageFile: photo?.name }
        const shown: TrekEnrichment = {
          ...entry,
          imageUrl: photo?.uri ?? imageUrl,
        }
        return { title, stored, shown }
      }),
    )

    const index: StoredSheet = {
      ...sheet,
      enrichment: Object.fromEntries(
        entries.map(({ title, stored }) => [title, stored]),
      ),
    }

    // A crash during the write must not leave half an index. `move` also
    // repoints the `File` it is called on, so each save makes new instances.
    const draft = new File(ROOT, `${INDEX_NAME}.draft`)
    await draft.write(JSON.stringify(index))
    await draft.move(new File(ROOT, INDEX_NAME), { overwrite: true })

    const kept = new Set(
      entries.flatMap(({ stored }) => stored.imageFile ?? []),
    )
    for (const item of PHOTOS.list()) {
      if (item instanceof File && !kept.has(item.name)) item.delete()
    }

    return {
      treks: sheet.treks,
      enrichment: Object.fromEntries(
        entries.map(({ title, shown }) => [title, shown]),
      ),
    }
  } catch {
    return { treks: sheet.treks, enrichment: sheet.enrichment }
  }
}
