import * as Location from 'expo-location'
import type { Fix, FixOptions } from './here'

/**
 * A fix to about 3 km. It orders treks that sit 5 km and more apart, it comes
 * faster than a GPS fix, and it tells the app less about the reader.
 */
const ACCURACY = Location.Accuracy.Low

export async function currentPosition({
  timeoutMs,
  maxAgeMs,
}: FixOptions): Promise<Fix> {
  const permission = await Location.requestForegroundPermissionsAsync()
  if (!permission.granted) return { status: 'denied' }

  const fix =
    (await Location.getLastKnownPositionAsync({ maxAge: maxAgeMs })) ??
    (await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: ACCURACY }),
      timeoutMs,
    ))
  if (!fix) return { status: 'failed' }

  return {
    status: 'found',
    at: { lat: fix.coords.latitude, lon: fix.coords.longitude },
  }
}

/** `getCurrentPositionAsync` has no time limit of its own. */
function withTimeout<T>(promise: Promise<T>, ms: number) {
  return new Promise<T | null>((resolve, reject) => {
    const timer = setTimeout(() => resolve(null), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}
