import { useTheme } from '@rootnative/core'
import { Motion } from '@rootnative/inertia'
import { IconButton, Row, Typography } from '@rootnative/material3'
import { Portal } from '@rootnative/material3/portal'
import type { MaterialTheme } from '@rootnative/material3/theme'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type ComponentRef,
} from 'react'
import { ScrollView, View, type ViewStyle } from 'react-native'
import { useSheetHeaderHeights } from './sheetLayout'
import { OVERLAY_HOST } from './Tip'

/** The space between the panel and its button, and the edges of the window. */
const GAP = 8

export const PANEL_PADDING = 20

interface Place {
  top: number
  right: number
  maxHeight: number
}

interface WindowPanelProps {
  visible: boolean
  onClose: () => void
  title: string
  /** The box of the button that opens the panel. */
  anchor: RefObject<ComponentRef<typeof View> | null>
  width: number
  /** A button in the title row. */
  action?: ReactNode
  children: ReactNode
}

function elementOf(ref: RefObject<ComponentRef<typeof View> | null>) {
  return ref.current as unknown as HTMLElement | null
}

/**
 * A panel under its button, for a wide web window. It has no scrim, so the
 * reader sees the page change, and can scroll it and press it.
 *
 * Not a `Menu`: that has the roles and the arrow keys of a list of actions,
 * and these panels hold chips, radios and a field.
 */
export function WindowPanel({ visible, ...props }: WindowPanelProps) {
  const { anchor } = props
  const minTop = useSheetHeaderHeights('small').collapsed
  const [place, setPlace] = useState<Place | null>(null)

  useLayoutEffect(() => {
    if (!visible) {
      setPlace(null)
      return
    }
    function measure() {
      const box = elementOf(anchor)?.getBoundingClientRect()
      // A screen below the top one has `display: none`, and a size of 0.
      if (!box?.width) return
      // Below the bar, also when the button scrolls away under it.
      const top = Math.max(box.bottom + GAP, minTop)
      const next = {
        top,
        right: Math.max(document.documentElement.clientWidth - box.right, GAP),
        maxHeight: window.innerHeight - top - GAP,
      }
      setPlace((last) =>
        last?.top === next.top &&
        last.right === next.right &&
        last.maxHeight === next.maxHeight
          ? last
          : next,
      )
    }
    measure()
    window.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [visible, anchor, minTop])

  if (!visible || !place) return null

  return (
    <Portal hostName={OVERLAY_HOST}>
      <PanelSurface {...props} place={place} />
    </Portal>
  )
}

type PanelSurfaceProps = Omit<WindowPanelProps, 'visible'> & { place: Place }

function PanelSurface({
  onClose,
  title,
  anchor,
  width,
  action,
  children,
  place,
}: PanelSurfaceProps) {
  const theme = useTheme<MaterialTheme>()
  const panel = useRef<ComponentRef<typeof View>>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useLayoutEffect(() => {
    const box = elementOf(panel)
    const button = elementOf(anchor)
    if (!box) return
    box.focus({ preventScroll: true })

    function isOutside(target: EventTarget | null) {
      return (
        target instanceof Node &&
        !box?.contains(target) &&
        // The button closes the panel with its own press.
        !button?.contains(target)
      )
    }
    function onPointerDown(event: PointerEvent) {
      if (isOutside(event.target)) close.current()
    }
    function onFocusIn(event: FocusEvent) {
      if (isOutside(event.target)) close.current()
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') close.current()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('focusin', onFocusIn)
      // A press on another control keeps its focus.
      const focused = document.activeElement
      if (focused === document.body || box.contains(focused)) {
        button
          ?.querySelector<HTMLElement>('button, [role="button"]')
          ?.focus({ preventScroll: true })
      }
    }
  }, [anchor])

  return (
    <Motion.View
      initial={{ opacity: 0, translateY: -GAP }}
      animate={{ opacity: 1, translateY: 0 }}
      transition="fold"
      style={{ position: 'absolute', top: place.top, right: place.right }}
    >
      <View
        ref={panel}
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        style={[
          {
            width,
            maxHeight: place.maxHeight,
            borderWidth: 1,
            borderColor: theme.colors.outline,
            borderRadius: theme.shape.cornerLarge,
            backgroundColor: theme.colors.surfaceContainerLow,
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.24)',
          },
          { outlineStyle: 'none' } as unknown as ViewStyle,
        ]}
      >
        <Row
          gap="xs"
          align="center"
          style={{ paddingStart: PANEL_PADDING, paddingEnd: 8, paddingTop: 8 }}
        >
          <Typography variant="titleLarge" level={2} style={{ flex: 1 }}>
            {title}
          </Typography>
          {action}
          <IconButton
            icon="close"
            variant="standard"
            size="small"
            accessibilityLabel="Close"
            onPress={onClose}
          />
        </Row>
        <ScrollView
          style={{ flexGrow: 0, flexShrink: 1 }}
          contentContainerStyle={{
            paddingHorizontal: PANEL_PADDING,
            paddingTop: 8,
            paddingBottom: PANEL_PADDING,
          }}
        >
          {children}
        </ScrollView>
      </View>
    </Motion.View>
  )
}
