/**
 * Keeps Waypoint on the device, so the site opens and works with no network
 * after one visit.
 *
 * Two caches:
 *
 * - The app cache: the pages, the bundles, the fonts and the icons of one
 *   deploy. `scripts/pwa/precache.mjs` writes their list into `BUILD` after
 *   `expo export`. Without that step the list is empty, and only the data
 *   cache works.
 * - The data cache: the trek file, the Wikipedia answers and the photos. The
 *   page names them in a `keep` message (`src/offline/serviceWorker.ts`), and
 *   the worker drops the answers that the page no longer names.
 *
 * Pages and data try the network first, so a deploy or a data edit shows on
 * the next visit. Photos come from the cache first, because a Wikimedia
 * thumbnail URL never changes its content.
 */

// `scripts/pwa/precache.mjs` replaces this line. Keep it on one line.
const BUILD = { version: 'dev', files: [] }

const APP_CACHE_PREFIX = 'waypoint-app-'
const APP_CACHE = `${APP_CACHE_PREFIX}${BUILD.version}`
const DATA_CACHE = 'waypoint-data-v1'

/** `src/offline/serviceWorker.ts` reads the same header. */
const SAVED_AT_HEADER = 'x-waypoint-saved-at'

/**
 * How long a page or a data request waits for the network before the saved
 * copy shows. A weak signal in the hills often connects and then stalls.
 */
const NETWORK_TIMEOUT_MS = 4000

const APP_FILES = new Set(
  BUILD.files.map((file) => new URL(file, self.location.origin).pathname),
)

const isTrekFile = (url) => /\/api\/v\d+\/treks\.json$/.test(url.pathname)
const isWikipediaApi = (url) =>
  url.origin === 'https://en.wikipedia.org' && url.pathname === '/w/api.php'
// The API gives photo URLs on `thumb.wikimedia.org` and on
// `upload.wikimedia.org`. Both paths start with `/wikipedia/`.
const isPhoto = (url) =>
  url.hostname.endsWith('.wikimedia.org') &&
  url.pathname.startsWith('/wikipedia/')

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(APP_CACHE)
      // `no-cache` checks each file with the server. A hashed bundle answers
      // 304 and comes from the browser cache, a page gets its new copy.
      await cache.addAll(
        BUILD.files.map((file) => new Request(file, { cache: 'no-cache' })),
      )
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(APP_CACHE_PREFIX) && name !== APP_CACHE) {
          await caches.delete(name)
        }
      }
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  const sameOrigin = url.origin === self.location.origin

  // A worker only gets the pages in its scope, so no path test is needed.
  if (request.mode === 'navigate') {
    if (sameOrigin) event.respondWith(networkFirst(event, () => savedPage(url)))
    return
  }

  if (isTrekFile(url) || isWikipediaApi(url)) {
    event.respondWith(
      networkFirst(event, () => savedData(request), { store: true }),
    )
  } else if (isPhoto(url)) {
    event.respondWith(cacheFirst(event))
  } else if (sameOrigin && APP_FILES.has(url.pathname)) {
    event.respondWith(appFile(request))
  }
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'keep' && Array.isArray(event.data.requests)) {
    event.waitUntil(keep(event.data.requests))
  }
})

/**
 * The network answer, or the saved copy when the network fails or takes
 * longer than `NETWORK_TIMEOUT_MS`. With no saved copy, it waits for the
 * network.
 */
async function networkFirst(event, saved, { store = false } = {}) {
  const network = fetch(event.request)
  if (store) {
    event.waitUntil(
      network
        .then((response) =>
          response.ok ? put(event.request, response.clone()) : undefined,
        )
        .catch(() => undefined),
    )
  }

  const timeout = new Promise((resolve) =>
    setTimeout(resolve, NETWORK_TIMEOUT_MS, null),
  )
  try {
    const response = await Promise.race([network, timeout])
    if (response) return response
  } catch {
    // The network failed before the timeout.
  }
  return (await saved()) ?? network
}

async function cacheFirst(event) {
  const cache = await caches.open(DATA_CACHE)
  const cached = await cache.match(event.request, { ignoreVary: true })
  if (cached) return cached

  const response = await fetch(event.request)
  if (response.ok) event.waitUntil(put(event.request, response.clone()))
  return response
}

async function appFile(request) {
  const cache = await caches.open(APP_CACHE)
  return (await cache.match(request, { ignoreSearch: true })) ?? fetch(request)
}

/**
 * The page of this path from the app cache. The list names `/waypoint/` and
 * `/waypoint/trek/kalsubai`, so a path that differs only in the last slash
 * still matches. The query string never selects a different page.
 */
async function savedPage(url) {
  const cache = await caches.open(APP_CACHE)
  const path = url.pathname
  const other = path.endsWith('/') ? path.slice(0, -1) : `${path}/`
  for (const candidate of [path, other]) {
    const page = await cache.match(new URL(candidate, url.origin).href, {
      ignoreSearch: true,
    })
    if (page) return page
  }
  return undefined
}

/**
 * The saved answer, marked with the time it was saved. The app shows that
 * time, so the reader knows the data is a copy.
 *
 * The app cache also has the trek file of the deploy. Only that cache may
 * ignore the query string: two Wikipedia batches differ only in the query.
 */
async function savedData(request) {
  const data = await caches.open(DATA_CACHE)
  const app = await caches.open(APP_CACHE)
  const cached =
    (await data.match(request, { ignoreVary: true })) ??
    (await app.match(request, { ignoreSearch: true, ignoreVary: true }))
  if (!cached) return undefined

  const savedAt =
    cached.headers.get(SAVED_AT_HEADER) ?? cached.headers.get('date')
  const headers = new Headers(cached.headers)
  headers.set(
    SAVED_AT_HEADER,
    savedAt ? new Date(savedAt).toISOString() : 'unknown',
  )
  return new Response(cached.body, {
    status: cached.status,
    statusText: cached.statusText,
    headers,
  })
}

/**
 * Stores an answer in the data cache with the time of the fetch. A
 * cross-origin answer hides its `date` header from the worker, so the worker
 * writes its own.
 */
async function put(request, response) {
  const headers = new Headers(response.headers)
  headers.set(SAVED_AT_HEADER, new Date().toISOString())
  const copy = new Response(await response.blob(), {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
  const cache = await caches.open(DATA_CACHE)
  await cache.put(request, copy)
}

/**
 * Fetches each named answer that the data cache doesn't have, and drops the
 * answers that the page didn't name. A failed fetch leaves the old copy.
 */
async function keep(requests) {
  const cache = await caches.open(DATA_CACHE)
  const wanted = new Set()

  await Promise.all(
    requests.map(async ({ url, headers }) => {
      const request = new Request(url, { headers, mode: 'cors' })
      wanted.add(request.url)
      if (await cache.match(request, { ignoreVary: true })) return
      try {
        const response = await fetch(request)
        if (response.ok) await put(request, response)
      } catch {
        // Offline again. The next visit asks for it again.
      }
    }),
  )

  for (const request of await cache.keys()) {
    if (!wanted.has(request.url)) await cache.delete(request)
  }
}
