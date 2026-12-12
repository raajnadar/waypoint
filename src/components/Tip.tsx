import { Tooltip } from '@rootnative/components/tooltip'
import type { ReactNode } from 'react'

/**
 * The host of each overlay of a screen: the settings menu and the tooltips.
 * `SettingsMenuHost` renders it, as large as the window.
 */
export const OVERLAY_HOST = 'settings-menu'

/**
 * A short name under a control with no text of its own. It shows on hover on
 * the web, and on a long press on a touch screen.
 *
 * The screen needs a `SettingsMenuHost` around it. On the web the root host
 * is as tall as the page, so a tooltip there opens a scroll offset away.
 */
export function Tip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <Tooltip side="bottom" hostName={OVERLAY_HOST} anchor={children}>
      {text}
    </Tooltip>
  )
}
