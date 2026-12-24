import { IconButton } from '@rootnative/components'
import { Menu } from '@rootnative/components/menu'
import { PortalHost } from '@rootnative/components/portal'
import { useTheme, useThemeMode, type ThemeMode } from '@rootnative/core'
import type { ReactNode } from 'react'
import { Platform, type ViewStyle } from 'react-native'
import {
  DETAIL_LEVELS,
  setDetailLevel,
  useDetailLevel,
  type DetailLevel,
} from '../data/detail'
import { useBarButton } from './barButton'
import { OVERLAY_HOST, Tip } from './Tip'

const DETAIL_LABEL: Record<DetailLevel, string> = {
  simple: 'Simple',
  full: 'Full',
}

const DETAIL_HELP: Record<DetailLevel, string> = {
  simple: 'The main figures, in plain words',
  full: 'All the figures',
}

/**
 * The colours of a chosen menu item: the fill of a selected chip. The menu's
 * own selection is the tertiary green, which this sheet keeps for the easy
 * grade.
 */
export function useChosenItem() {
  const theme = useTheme()

  return {
    containerColor: theme.colors.secondaryContainer,
    contentColor: theme.colors.onSecondaryContainer,
  }
}

const THEME_MODES: readonly ThemeMode[] = ['system', 'light', 'dark']

const THEME_LABEL: Record<ThemeMode, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
}

/**
 * The settings of the whole app, as a menu on the button in the top bar. The
 * app saves each one on the device, not in the URL, so a shared link opens
 * with the settings of the reader who opens it.
 *
 * A press on a level or a theme keeps the menu open, so the reader sees the
 * page change behind it.
 */
export function SettingsMenu() {
  const theme = useTheme()
  const level = useDetailLevel()
  const { mode, setMode } = useThemeMode()
  const barButton = useBarButton()
  const chosen = useChosenItem()
  // The outline of a plate, so the menu reads as paper of the same sheet. Each
  // group has it, because the surface of a menu with two groups is clear.
  const outline = { borderWidth: 1, borderColor: theme.colors.outline }

  return (
    <Menu
      variant="vertical"
      align="end"
      offset={4}
      hostName={OVERLAY_HOST}
      anchor={
        <Tip text="Settings">
          <IconButton
            icon="cog-outline"
            {...barButton}
            accessibilityLabel="Settings"
          />
        </Tip>
      }
    >
      <Menu.Group label="Detail" style={outline}>
        {DETAIL_LEVELS.map((entry) => (
          <Menu.Item
            key={entry}
            label={DETAIL_LABEL[entry]}
            supportingText={DETAIL_HELP[entry]}
            selected={level === entry}
            selectedLeadingIcon="check"
            {...(level === entry ? chosen : null)}
            closeOnPress={false}
            onPress={() => setDetailLevel(entry)}
          />
        ))}
      </Menu.Group>
      <Menu.Group label="Theme" style={outline}>
        {THEME_MODES.map((entry) => (
          <Menu.Item
            key={entry}
            label={THEME_LABEL[entry]}
            supportingText={
              entry === 'system' ? 'The same as your device' : undefined
            }
            selected={mode === entry}
            selectedLeadingIcon="check"
            {...(mode === entry ? chosen : null)}
            closeOnPress={false}
            onPress={() => setMode(entry)}
          />
        ))}
      </Menu.Group>
    </Menu>
  )
}

/**
 * The menu puts itself at the place of its button in the window. On the web
 * the document scrolls, and a host as tall as the page would open the menu a
 * scroll offset away from the button.
 *
 * The top bar has `zIndex: 1`, and the scrim of a sheet must cover it.
 */
const WINDOW_FILL: ViewStyle = {
  zIndex: 2,
  ...Platform.select({ web: { position: 'fixed' } as unknown as ViewStyle }),
}

/**
 * On the web the page grows with its content — see `PAGE_FILL`. The `flex: 1`
 * of the host would fix it at the height of its parent.
 */
const PAGE_GROW = Platform.select({
  web: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto' } as ViewStyle,
})

/**
 * Where the settings menu of one screen draws. Put it around the page of
 * each screen that has a `SettingsMenu`.
 *
 * Each screen has a root host of its own, not one host around the app. On
 * native the trek page is a modal above the gallery, and a host around the
 * app lies below that modal. On the web the rules of `app/+html.tsx` reach
 * the overlay of a host around the app, and make each page one window taller.
 */
export function SettingsMenuHost({ children }: { children: ReactNode }) {
  return (
    <PortalHost style={PAGE_GROW}>
      {children}
      <PortalHost name={OVERLAY_HOST} style={WINDOW_FILL} />
    </PortalHost>
  )
}
