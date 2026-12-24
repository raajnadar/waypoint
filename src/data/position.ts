import type { Fix, FixOptions } from './here'

/**
 * The browser asks for the permission itself. The `timeout` starts after the
 * reader answers. `expo-location` isn't used here: on the web it needs
 * `navigator.permissions`, which older Safari doesn't have.
 */
export function currentPosition({
  timeoutMs,
  maxAgeMs,
}: FixOptions): Promise<Fix> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ status: 'failed' })
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          status: 'found',
          at: { lat: coords.latitude, lon: coords.longitude },
        }),
      (error) =>
        resolve({
          status: error.code === error.PERMISSION_DENIED ? 'denied' : 'failed',
        }),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: maxAgeMs },
    )
  })
}

/** A page can't open the settings of the browser. */
export async function openSettingsIfBlocked() {
  return false
}
