import {
  defaultTopAppBarTokens,
  useBreakpointValue,
  useTheme,
  useWindowDimensions,
} from '@rootnative/core'
import { useColorTransition, useTransform } from '@rootnative/inertia'
import type { SharedValue } from '@rootnative/inertia/reanimated'
import { useMemo } from 'react'
import { HEADER_ALPHA, withAlpha } from '../theme/color'
import {
  Platform,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native'

/**
 * True for a measure that a screen must not store. On web, the stack keeps the
 * screen below the top one mounted, with `display: none`, so each `onLayout`
 * there reports a size of 0. A screen that stored it laid out for a width of 0,
 * and on each return it drew the sheet again and moved the plates in from the
 * corner of the window.
 */
export function isHiddenMeasure(event: LayoutChangeEvent) {
  return event.nativeEvent.layout.width === 0
}

/**
 * How wide the reading column may get. A survey sheet is a fixed size: on a
 * wide window an unconstrained list stretches a card to 2000px.
 */
export const SHEET_MAX_WIDTH = 720

/**
 * Padding and centring for a sheet's scroll content. It is a
 * `contentContainerStyle`, so the scroll bar stays at the window edge while
 * the plates sit in a centred column.
 *
 * `wideMaxWidth` replaces the column cap from the `expanded` breakpoint up,
 * for a screen that lays two columns side by side there.
 *
 * The margin must come from `useBreakpointValue`, which is hydration-safe.
 * `useWindowDimensions()` from `react-native` reads `width: 0` on the static
 * export, and React 19 adopts a server style on a mismatch, so a wide window
 * keeps the phone margin.
 */
export function useSheetContentStyle(
  gap: number,
  wideMaxWidth = SHEET_MAX_WIDTH,
): SheetContentStyle {
  const padding = useBreakpointValue({ compact: 20, medium: 32 })
  const maxWidth = useBreakpointValue({
    compact: SHEET_MAX_WIDTH,
    expanded: wideMaxWidth,
  })

  return {
    padding,
    gap,
    width: '100%' as const,
    maxWidth,
    alignSelf: 'center' as const,
  }
}

/**
 * True from the `expanded` breakpoint up, where a screen shows two columns.
 * It is false for the first render of the static export — see
 * `useSheetContentStyle`.
 */
export function useWideSheet() {
  return useBreakpointValue({ compact: false, expanded: true })
}

/**
 * Pads the `AppBar` so its edges line up with the content column. The bar
 * spans the window, and the column is centred, so on a wide window the title
 * sat far to the left of the plates.
 *
 * The start edge lines up the first thing in the bar: the back button when
 * the bar has one, else the title. The end edge lines up the last action.
 * The math follows the `TopAppBarTokens` geometry in `@rootnative/core`.
 */
export function useSheetBarInset(
  { padding, maxWidth }: SheetContentStyle,
  { leading = false }: { leading?: boolean } = {},
): ViewStyle {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const bar = theme.topAppBar ?? defaultTopAppBarTokens
  const gutter = Math.max((width - maxWidth) / 2, 0) + padding
  const start = leading
    ? bar.horizontalPadding
    : bar.horizontalPadding + bar.titleStartInset

  return {
    paddingStart: Math.max(Math.round(gutter - start), 0),
    paddingEnd: Math.max(Math.round(gutter - bar.horizontalPadding), 0),
  }
}

/**
 * The row that holds the two columns of a wide sheet. `flex-start`, because a
 * side column sticks only if it is shorter than the row.
 */
export const SPLIT_ROW: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'flex-start',
  gap: 32,
}

/** The column of a `SPLIT_ROW` that takes the width the side column leaves. */
export const MAIN_COLUMN: ViewStyle = { flex: 1, minWidth: 0 }

/**
 * Keeps a side column in view while the page scrolls past it, on web. Native
 * scrolls a `ScrollView`, where `sticky` does not exist, so the column scrolls
 * with the page there.
 *
 * The parent row must set `alignItems: 'flex-start'`. A stretched column is as
 * tall as the row, so it has no room to stick in.
 */
export function stickyColumnStyle(top: number): ViewStyle | undefined {
  return Platform.OS === 'web'
    ? ({ position: 'sticky', top } as unknown as ViewStyle)
    : undefined
}

/**
 * What `useSheetContentStyle` returns. Callers read back `padding` and
 * `maxWidth`.
 */
export type SheetContentStyle = {
  padding: number
  gap: number
  width: '100%'
  maxWidth: number
  alignSelf: 'center'
}

/** The heights a screen lays its content around, in points. */
export interface SheetHeaderHeights {
  /** The bar at rest. The content starts below this line. */
  expanded: number
  /** The bar once it has collapsed. The scroll indicator starts here. */
  collapsed: number
}

/**
 * The bar heights, from the theme's `topAppBar` tokens. A `small` bar does not
 * collapse, so both values are the same.
 */
export function useSheetHeaderHeights(
  variant: 'small' | 'large',
): SheetHeaderHeights {
  const theme = useTheme()
  const collapsed = theme.topAppBar?.smallContainerHeight ?? 64
  const expanded =
    variant === 'large'
      ? (theme.topAppBar?.largeContainerHeight ?? 152)
      : collapsed

  return { expanded, collapsed }
}

/**
 * The box that holds the bar over the page. The bar floats over the content,
 * not above it in the flex column.
 *
 * A collapsing bar animates its real `height`. In the column, that resized the
 * scroller on every frame of the collapse: the content moved at twice the
 * finger's speed, the contour sheet slid against the plates, and the scroll
 * indicator lost its track. Over the content, the bar changes size and nothing
 * else moves.
 *
 * Native pins the box with `position: 'absolute'`. Web scrolls the document,
 * so it uses `sticky` with a negative margin of the same height, which takes
 * the box out of the flow. `sticky` is a web-only value, so the type
 * needs the cast. Sticky is capped by the containing block, so every box
 * between `#root` and this one must grow with the page — see `app/+html.tsx`.
 *
 * `box-none` because on web the box keeps the expanded height: the part below
 * a collapsed bar must pass touches to the plates under it.
 */
export function sheetHeaderBoxStyle(heights: SheetHeaderHeights): ViewStyle {
  return Platform.OS === 'web'
    ? ({
        position: 'sticky',
        top: 0,
        height: heights.expanded,
        marginBottom: -heights.expanded,
        zIndex: 1,
        pointerEvents: 'box-none',
      } as unknown as ViewStyle)
    : { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 }
}

/**
 * How a screen's root fills the window. `flex: 1` fixes the root at one window,
 * which is right on native and wrong on web, where the page must grow past it.
 *
 * The three flex keys are needed as well as `minHeight`: `Layout` applies its
 * own `{ flex: 1 }` before this style, so `minHeight` alone leaves
 * `flex-basis: 0%` and the root still sizes from its parent, not its content.
 */
export const PAGE_FILL: ViewStyle =
  Platform.OS === 'web'
    ? ({
        minHeight: '100vh',
        flexGrow: 0,
        flexShrink: 0,
        flexBasis: 'auto',
      } as unknown as ViewStyle)
    : { flex: 1 }

/**
 * How far the page scrolls before the bar reaches its settled veil, in points.
 * Short on purpose: the bar must carry its surface before the first plate
 * reaches it, or the plate reads through the title.
 */
const HEADER_SETTLED_AT = 56

/**
 * The bar's own surface: clear on the sheet, veiled once the page moves. The
 * screens pass `containerColor="transparent"`, so this paints the band instead.
 *
 * Three choices hold the fade together:
 *
 *  - Both ends are the same colour, the near one at zero alpha. The keyword
 *    `transparent` is `rgba(0, 0, 0, 0)`, which drags the fade through black.
 *  - `surfaceContainer`, not `surface`: the page is already `surface`, so the
 *    settled band would not be visible against it.
 *  - The far end stops at `HEADER_ALPHA`. A solid band swallows the plate
 *    passing under it.
 */
export function useSheetHeaderSurface(scrollY: SharedValue<number>) {
  const theme = useTheme()
  const container = theme.colors.surfaceContainer
  const clear = useMemo(() => withAlpha(container, 0), [container])
  const settled = useMemo(() => withAlpha(container, HEADER_ALPHA), [container])

  const progress = useTransform(scrollY, [0, HEADER_SETTLED_AT], [0, 1])

  return useColorTransition(progress, [clear, settled])
}
