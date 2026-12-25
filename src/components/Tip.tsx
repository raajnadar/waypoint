import { Tooltip } from '@rootnative/components/tooltip'
import { cloneElement, type ReactElement } from 'react'
import { Platform, type FocusEvent } from 'react-native'

/**
 * The host of each overlay of a screen: the menus, the dialogs, the sheets and
 * the tooltips. `SettingsMenuHost` renders it, as large as the window.
 */
export const OVERLAY_HOST = 'settings-menu'

interface TipProps {
  text: string
  children: ReactElement<ButtonProps>
  onPress?: () => void
}

interface ButtonProps {
  accessibilityLabel?: string
  onFocus?: (event: FocusEvent) => void
}

/**
 * A short name under a control with no text of its own. It shows on hover on
 * the web, and on a long press on a touch screen.
 *
 * The screen needs a `SettingsMenuHost` around it. On the web the root host
 * is as tall as the page, so a tooltip there opens a scroll offset away.
 *
 * As the `anchor` of a `Menu`, it hands the props that the menu adds to the
 * button. Don't put it around the `Menu`: the focus of an item then opens the
 * tooltip over the menu.
 */
export function Tip({ text, children, ...anchorProps }: TipProps) {
  return (
    <Tooltip
      side="bottom"
      hostName={OVERLAY_HOST}
      anchor={
        // The tooltip calls the handlers and reads the label of its anchor, so
        // the anchor needs the props of the button too.
        <TipButton {...children.props} {...anchorProps} button={children} />
      }
    >
      {text}
    </Tooltip>
  )
}

/**
 * The button, with a focus that opens the tooltip for the keyboard only. On
 * the web a tap focuses the button too, and so does a menu that closes.
 */
function TipButton({
  button,
  onFocus,
  ...props
}: ButtonProps & { button: ReactElement<ButtonProps> }) {
  return cloneElement(button, {
    ...props,
    onFocus: (event) => {
      if (isKeyboardFocus(event)) onFocus?.(event)
    },
  })
}

function isKeyboardFocus(event: FocusEvent) {
  if (Platform.OS !== 'web') return true
  return (event.target as unknown as Element).matches(':focus-visible')
}
