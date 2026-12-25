import { Platform } from 'react-native'
import type { TrekEnrichment } from './types'

const ENDPOINT = 'https://en.wikipedia.org/w/api.php'

/**
 * Wikimedia blocks an anonymous client outright: the API answers 403, not 429.
 *
 * It must go in `User-Agent`. `Api-User-Agent` is only a fallback for
 * browsers, which send their own `User-Agent` underneath. React Native sends
 * none, so a request with `Api-User-Agent` alone looks anonymous and is
 * refused — which is why this failed on device while it worked on web.
 */
export const USER_AGENT =
  'rootnative-ui-example/1.0 (https://github.com/rootnative)'

/** Headers every Wikimedia request needs. */
export const WIKIMEDIA_HEADERS = { 'User-Agent': USER_AGENT }

/**
 * A browser sends its own agent. The image host doesn't allow ours in its CORS
 * answer: Chromium ignores the header, but Firefox and Safari block the photo.
 */
const IMAGE_HEADERS = Platform.OS === 'web' ? undefined : WIKIMEDIA_HEADERS

/**
 * Fetch a Wikimedia image and return it as a `data:` URI.
 *
 * `upload.wikimedia.org` refuses anonymous clients like the API does, and
 * `headers` on an `<Image source>` cannot satisfy it on Android: the native
 * loader prepends its own client token, so the agent arrives as
 * `okhttp/4.x <our agent>`, which Wikimedia answers 403 while `<our agent>`
 * alone answers 200. `fetch` does honour the header, so the bytes come through
 * here and reach the Image as a `data:` URI.
 *
 * The cost is accepted: base64 sits in JS memory at about 4/3 of its encoded
 * size and misses the native disk cache. Do not copy this for a long list.
 */
export async function fetchImageAsDataUri(
  url: string,
  signal?: AbortSignal,
): Promise<string | undefined> {
  try {
    const response = await fetch(url, { signal, headers: IMAGE_HEADERS })
    if (!response.ok) return undefined

    const blob = await response.blob()

    return await new Promise<string | undefined>((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : undefined)
      reader.onerror = () => resolve(undefined)
      reader.readAsDataURL(blob)
    })
  } catch {
    return undefined
  }
}

/**
 * Width we ask for. The API snaps this to a rendition that exists and returns
 * that URL — 900 comes back as the real 960px file.
 *
 * Never build a thumbnail URL by substituting a width into the path: Wikimedia
 * serves a fixed set of renditions and answers 400 for any other width.
 */
const THUMB_WIDTH = 900

/**
 * The most intro extracts the API returns for one request. Past this it
 * leaves the extract off the remaining pages and asks the client to continue.
 */
const MAX_EXTRACTS = 20

interface ApiPage {
  title: string
  thumbnail?: { source: string; width: number; height: number }
  extract?: string
}

interface TitleRewrite {
  from: string
  to: string
}

interface ApiQuery {
  pages?: ApiPage[]
  normalized?: TitleRewrite[]
  redirects?: TitleRewrite[]
}

/**
 * Maps each title in the answer back to the title we asked for. The API
 * answers in arbitrary order and rewrites the titles it normalizes or
 * redirects, so results can't be matched by position.
 */
function requestedTitles(query: ApiQuery | undefined, wikiTitles: string[]) {
  const requestedFor = new Map<string, string>()
  for (const title of wikiTitles) requestedFor.set(title, title)
  for (const entry of query?.normalized ?? []) {
    requestedFor.set(entry.to, requestedFor.get(entry.from) ?? entry.from)
  }
  for (const entry of query?.redirects ?? []) {
    requestedFor.set(entry.to, requestedFor.get(entry.from) ?? entry.from)
  }
  return requestedFor
}

/**
 * The remote URL of each page's lead photo, keyed by the requested wiki title.
 *
 * For link preview tags. A crawler fetches the photo itself, so this keeps
 * the remote URL where `fetchEnrichment` returns a `data:` URI. A failure
 * resolves to an empty map, and the preview goes without a photo.
 */
export async function fetchPhotoUrls(
  wikiTitles: string[],
): Promise<Record<string, string>> {
  if (wikiTitles.length === 0) return {}

  const params = new URLSearchParams({
    action: 'query',
    prop: 'pageimages',
    titles: wikiTitles.join('|'),
    pithumbsize: String(THUMB_WIDTH),
    redirects: '1',
    format: 'json',
    formatversion: '2',
  })

  try {
    const response = await fetch(`${ENDPOINT}?${params}`, {
      headers: WIKIMEDIA_HEADERS,
    })
    if (!response.ok) return {}

    const query: ApiQuery | undefined = (await response.json())?.query
    const requestedFor = requestedTitles(query, wikiTitles)

    return Object.fromEntries(
      (query?.pages ?? []).flatMap((page) =>
        page.thumbnail
          ? [
              [
                requestedFor.get(page.title) ?? page.title,
                page.thumbnail.source,
              ],
            ]
          : [],
      ),
    )
  } catch {
    return {}
  }
}

function enrichmentBatches(wikiTitles: string[]) {
  return Array.from(
    { length: Math.ceil(wikiTitles.length / MAX_EXTRACTS) },
    (_, index) =>
      wikiTitles.slice(index * MAX_EXTRACTS, (index + 1) * MAX_EXTRACTS),
  )
}

function enrichmentUrl(wikiTitles: string[]) {
  const params = new URLSearchParams({
    action: 'query',
    prop: 'pageimages|extracts',
    titles: wikiTitles.join('|'),
    pithumbsize: String(THUMB_WIDTH),
    exintro: '1',
    explaintext: '1',
    redirects: '1',
    format: 'json',
    formatversion: '2',
    origin: '*',
  })
  return `${ENDPOINT}?${params}`
}

/**
 * The exact API URLs `fetchEnrichment` asks for these titles. The web
 * service worker keeps their answers under these keys for offline use.
 */
export function enrichmentUrls(wikiTitles: string[]) {
  return enrichmentBatches(wikiTitles).map(enrichmentUrl)
}

/**
 * Fetch Wikipedia facts for every trek page, in batches of `MAX_EXTRACTS`.
 *
 * Returns a map keyed by the requested wiki title. Enrichment is decorative,
 * so a failed batch leaves its pages out of the map.
 *
 * `saved` is the enrichment of the saved sheet. A photo whose Wikimedia URL
 * didn't change comes from there, so a launch after the first downloads no
 * photos.
 */
export async function fetchEnrichment(
  wikiTitles: string[],
  saved: Record<string, TrekEnrichment> = {},
  signal?: AbortSignal,
): Promise<Record<string, TrekEnrichment>> {
  const results = await Promise.all(
    enrichmentBatches(wikiTitles).map((batch) =>
      fetchEnrichmentBatch(batch, saved, signal),
    ),
  )
  return Object.assign({}, ...results)
}

/**
 * Wikipedia facts for up to `MAX_EXTRACTS` pages in one request.
 *
 * The API answers in arbitrary order and rewrites titles it redirects, so
 * results are matched through the `redirects` / `normalized` tables rather
 * than by position.
 */
async function fetchEnrichmentBatch(
  wikiTitles: string[],
  saved: Record<string, TrekEnrichment>,
  signal?: AbortSignal,
): Promise<Record<string, TrekEnrichment>> {
  if (wikiTitles.length === 0) return {}

  try {
    const response = await fetch(enrichmentUrl(wikiTitles), {
      signal,
      headers: {
        'User-Agent': USER_AGENT,
        // For the web build, where the browser strips the header above.
        'Api-User-Agent': USER_AGENT,
      },
    })

    if (!response.ok) return {}

    const query: ApiQuery | undefined = (await response.json())?.query
    const pages = query?.pages ?? []
    const requestedFor = requestedTitles(query, wikiTitles)

    // Together rather than in sequence: in a row, the last card would wait on
    // every card before it.
    const entries = await Promise.all(
      pages.map(async (page) => {
        const key = requestedFor.get(page.title) ?? page.title
        const source = page.thumbnail?.source
        const savedPhoto =
          source && saved[key]?.imageSource === source
            ? saved[key].imageUrl
            : undefined

        const enrichment: TrekEnrichment = {
          // A `data:` URI or a saved `file:` URI, never the remote URL — see
          // `fetchImageAsDataUri`.
          imageUrl:
            savedPhoto ??
            (source ? await fetchImageAsDataUri(source, signal) : undefined),
          imageSource: source,
          imageWidth: page.thumbnail?.width,
          imageHeight: page.thumbnail?.height,
          // The API ends an extract with blank lines, and the page keeps
          // line breaks, so they showed as an empty band under the text.
          extract: page.extract?.trim(),
        }

        return [key, enrichment] as const
      }),
    )

    return Object.fromEntries(entries)
  } catch {
    return {}
  }
}
