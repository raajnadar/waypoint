/**
 * The same colour at a new alpha. Takes the `#RRGGBB` and `#RGB` forms the
 * Survey palettes use, and returns any other form untouched.
 */
export function withAlpha(color: string, alpha: number): string {
  const hex = color.trim()
  if (!hex.startsWith('#')) return color

  const body = hex.slice(1)
  const full =
    body.length === 3
      ? body
          .split('')
          .map((c) => c + c)
          .join('')
      : body
  if (full.length !== 6) return color

  const value = Number.parseInt(full, 16)
  if (Number.isNaN(value)) return color

  const r = (value >> 16) & 255
  const g = (value >> 8) & 255
  const b = value & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/**
 * How opaque a foreground surface is. Solid: at 0.7 the contour rings showed
 * under the text of each card, and readers found the cards hard to scan.
 */
export const SURFACE_ALPHA = 1

/**
 * The header's veil once the page scrolls under it. Solid: at 0.98 the bright
 * type of the night sheet still showed through as a ghost of the title.
 */
export const HEADER_ALPHA = 1
