/**
 * The header the service worker adds to an answer that it serves from its
 * cache because the network failed. The value is the ISO time of the cached
 * copy. `public/sw.js` uses the same name.
 */
export const SAVED_AT_HEADER = 'x-waypoint-saved-at'

export interface KeepRequest {
  url: string
  headers?: Record<string, string>
}

/**
 * Asks the service worker to keep the answers to these requests for offline
 * use, and to drop the answers it keeps for other requests.
 *
 * The first visit fetches the data before the service worker controls the
 * page, so the worker never sees those answers. This message lets it fetch
 * them again. The photos usually come from the browser cache.
 */
export async function keepForOffline(requests: KeepRequest[]) {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return

  try {
    // `ready` never settles when no worker is registered, as in development.
    if (!(await navigator.serviceWorker.getRegistration())) return
    const registration = await navigator.serviceWorker.ready
    registration.active?.postMessage({ type: 'keep', requests })
  } catch {
    // Offline use is an extra. The page works without it.
  }
}
