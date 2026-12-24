/** A place the reader chose as their start, kept on the device. */
export interface ChosenPlace {
  name: string
  lat: number
  lon: number
}

/** `null` for a missing copy, or one with wrong fields. Bad JSON throws. */
export function parsePlace(
  text: string | null | undefined,
): ChosenPlace | null {
  if (!text) return null
  const value: unknown = JSON.parse(text)
  if (typeof value !== 'object' || value === null) return null
  const { name, lat, lon } = value as Record<string, unknown>
  return typeof name === 'string' &&
    typeof lat === 'number' &&
    typeof lon === 'number'
    ? { name, lat, lon }
    : null
}
