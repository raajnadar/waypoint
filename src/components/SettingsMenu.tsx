import { IconButton, Typography } from '@rootnative/components'
import { BottomSheet } from '@rootnative/components/bottom-sheet'
import { List, ListItem } from '@rootnative/components/list'
import { PortalHost } from '@rootnative/components/portal'
import { Radio } from '@rootnative/components/radio'
import { useTheme, useThemeMode, type ThemeMode } from '@rootnative/core'
import { useState, type ReactNode } from 'react'
import { Platform, ScrollView, type ViewStyle } from 'react-native'
import {
  DETAIL_LEVELS,
  setDetailLevel,
  useDetailLevel,
  type DetailLevel,
} from '../data/detail'
import { useBarButton } from './barButton'
import { OVERLAY_HOST, Tip } from './Tip'
import { WindowDialog } from './WindowDialog'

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

const THEME_HELP: Partial<Record<ThemeMode, string>> = {
  system: 'The same as your device',
}

const TITLE = 'Settings'

const DIALOG_WIDTH = 400

/** The same padding as the dialog, which has its own. */
const SHEET_PADDING: ViewStyle = { paddingHorizontal: 24 }

/**
 * Lines a list up with the title above it. `List` sets its side padding with
 * a key for each side, and those win over `paddingHorizontal`.
 */
const FLUSH = {
  paddingLeft: 0,
  paddingRight: 0,
  paddingStart: 0,
  paddingEnd: 0,
}

/** The radio is 48 tall, a full touch target, so a row adds no padding. */
const OPTION_ROW: ViewStyle = {
  ...FLUSH,
  alignItems: 'center',
  paddingVertical: 0,
  minHeight: 48,
}
/** The padding keeps help text that wraps, at a large text size, off the next row. */
const OPTION_ROW_WITH_HELP: ViewStyle = { ...OPTION_ROW, paddingVertical: 4 }

/**
 * The settings of the whole app, on the button in the top bar: a dialog on the
 * web, and a sheet from the bottom on native. The app saves each one on the
 * device, not in the URL, so a shared link opens with the settings of the
 * reader who opens it.
 *
 * A press on a level or a theme keeps the options open, so the reader sees the
 * page change behind them.
 */
export function SettingsMenu() {
  const barButton = useBarButton()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Tip text={TITLE}>
        <IconButton
          icon="cog-outline"
          {...barButton}
          accessibilityLabel={TITLE}
          onPress={() => setOpen(true)}
        />
      </Tip>
      {Platform.OS === 'web' ? (
        <WindowDialog
          visible={open}
          onClose={close}
          title={TITLE}
          closeLabel="Done"
          maxWidth={DIALOG_WIDTH}
        >
          <SettingsOptions />
        </WindowDialog>
      ) : (
        <BottomSheet
          visible={open}
          onDismiss={close}
          hostName={OVERLAY_HOST}
          accessibilityLabel={TITLE}
        >
          <Typography variant="titleLarge" level={2} style={SHEET_PADDING}>
            {TITLE}
          </Typography>
          <ScrollView
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={SHEET_PADDING}
          >
            <SettingsOptions />
          </ScrollView>
        </BottomSheet>
      )}
    </>
  )
}

function SettingsOptions() {
  const level = useDetailLevel()
  const { mode, setMode } = useThemeMode()

  return (
    <>
      <OptionGroup
        title="Detail"
        options={DETAIL_LEVELS}
        labels={DETAIL_LABEL}
        help={DETAIL_HELP}
        value={level}
        onChange={setDetailLevel}
      />
      <OptionGroup
        title="Theme"
        options={THEME_MODES}
        labels={THEME_LABEL}
        help={THEME_HELP}
        value={mode}
        onChange={setMode}
      />
    </>
  )
}

interface OptionGroupProps<T extends string> {
  title: string
  options: readonly T[]
  labels: Record<T, string>
  help: Partial<Record<T, string>>
  value: T
  onChange: (value: T) => void
}

function OptionGroup<T extends string>({
  title,
  options,
  labels,
  help,
  value,
  onChange,
}: OptionGroupProps<T>) {
  return (
    <List
      headline={title}
      headingLevel={3}
      headlineStyle={FLUSH}
      role="radiogroup"
      aria-label={title}
    >
      {options.map((option) => (
        <ListItem
          key={option}
          headlineText={labels[option]}
          supportingText={help[option]}
          supportingTextNumberOfLines={0}
          leadingContent={<Radio value={value === option} />}
          style={help[option] ? OPTION_ROW_WITH_HELP : OPTION_ROW}
          role="radio"
          aria-checked={value === option}
          onPress={() => onChange(option)}
        />
      ))}
    </List>
  )
}

/**
 * A menu puts itself at the place of its button in the window. On the web the
 * document scrolls, and a host as tall as the page would open the menu a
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
 * Where the settings and the other overlays of one screen draw. Put it around the page of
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
