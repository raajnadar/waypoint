import { useTheme } from '@rootnative/core'
import type { MaterialTheme } from '@rootnative/material3/theme'

/**
 * The look of an icon button in a top bar: a card-coloured square with round
 * corners and a hairline, the same as the find field under it.
 */
export function useBarButton() {
  const theme = useTheme<MaterialTheme>()

  return {
    variant: 'outlined',
    shape: 'square',
    containerColor: theme.colors.surfaceContainerLow,
    // `containerColor` also sets the border, so state the outline back.
    style: { borderWidth: 1, borderColor: theme.colors.outline },
  } as const
}
