import { Button, Column, Row, Typography } from '@rootnative/components'
import { BottomSheet } from '@rootnative/components/bottom-sheet'
import { Dialog } from '@rootnative/components/dialog'
import { Icon } from '@rootnative/components/icon'
import { List, ListItem } from '@rootnative/components/list'
import { Portal, PortalHost } from '@rootnative/components/portal'
import { useTheme } from '@rootnative/core'
import { Link } from 'expo-router'
import { useEffect, useRef, useState, type ComponentRef } from 'react'
import {
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type TextInput,
  type ViewStyle,
} from 'react-native'
import { choosePlace } from '../data/here'
import {
  OSM_COPYRIGHT_URL,
  PLACE_SOURCE_URL,
  usePlaceSearch,
  type FoundPlace,
  type PlaceSearch,
} from '../data/places'
import { FindField } from './FindField'
import { useWideSheet } from './sheetLayout'
import { OVERLAY_HOST } from './Tip'
import { useSettledText } from './useSettledText'

const TITLE = 'Choose a place'

/** How long the field must stay still before the app asks Photon. */
const SEARCH_SETTLE_MS = 300

/**
 * A fixed height, so the sheet doesn't move when results come. The height is
 * a part of the space above the keyboard. A phone browser doesn't report its
 * keyboard, and this puts the field near the top, clear of it.
 */
const SHEET_SNAP_POINTS: ['90%'] = ['90%']

/** The dialog is as wide as the widest find field, with its padding of 24. */
const DIALOG_WIDTH = 480 + 2 * 24

/** The search in the dialog. Fixed for the same reason as the sheet. */
const DIALOG_BODY_HEIGHT = 380

const DIALOG_HOST: ViewStyle = {
  ...StyleSheet.absoluteFill,
  pointerEvents: 'box-none',
}

interface PlacePickerProps {
  visible: boolean
  onClose: () => void
}

/**
 * The reader types where they start from, and picks it from a list. The app
 * then measures and routes from that place, as from a position of the device.
 *
 * A sheet from the bottom, or a dialog on a wide web window. Native keeps the
 * sheet at each size: a dialog doesn't move for the keyboard, and its body
 * uses the first tap on a result to close the keyboard.
 */
export function PlacePicker({ visible, onClose }: PlacePickerProps) {
  const theme = useTheme()
  const wide = useWideSheet()
  const outline = { borderWidth: 1, borderColor: theme.colors.outline }

  function close() {
    if (Platform.OS !== 'web') Keyboard.dismiss()
    onClose()
  }

  if (Platform.OS === 'web' && wide) {
    return (
      // `Dialog` takes no host name, and the root host is as tall as the
      // page. A root host inside the window host centres it in the window.
      <Portal hostName={OVERLAY_HOST}>
        <PortalHost style={DIALOG_HOST}>
          <Dialog
            visible={visible}
            onDismiss={close}
            containerColor={theme.colors.surfaceContainerLow}
            style={[outline, { maxWidth: DIALOG_WIDTH }]}
          >
            <Dialog.Title>{TITLE}</Dialog.Title>
            <Dialog.Content>
              <View style={{ height: DIALOG_BODY_HEIGHT }}>
                <PlaceSearchPanel onChosen={close} />
              </View>
            </Dialog.Content>
            <Dialog.Actions>
              <Button variant="text" onPress={close}>
                Cancel
              </Button>
            </Dialog.Actions>
          </Dialog>
        </PortalHost>
      </Portal>
    )
  }

  return (
    <BottomSheet
      visible={visible}
      onDismiss={close}
      snapPoints={SHEET_SNAP_POINTS}
      hostName={OVERLAY_HOST}
      accessibilityLabel={TITLE}
    >
      <View style={{ height: '100%', paddingHorizontal: 20, gap: 16 }}>
        <Typography variant="titleLarge" level={2}>
          {TITLE}
        </Typography>
        <PlaceSearchPanel onChosen={close} />
      </View>
    </BottomSheet>
  )
}

/** Mounts with each opening, so each search starts empty. */
function PlaceSearchPanel({ onChosen }: { onChosen: () => void }) {
  const theme = useTheme()
  const muted = theme.colors.onSurfaceVariant
  const [query, setQuery] = useState('')
  const settled = useSettledText(query.trim(), SEARCH_SETTLE_MS)
  const search = usePlaceSearch(settled)
  const field = useRef<ComponentRef<typeof TextInput>>(null)

  // On web the sheet and the dialog move the focus to their first control
  // when they open, and that is after `autoFocus`. The field takes it in the
  // next frame. The sheet starts below the window, so a plain focus would
  // scroll the page.
  useEffect(() => {
    if (Platform.OS !== 'web') return
    const frame = requestAnimationFrame(() => {
      const input = field.current as unknown as HTMLElement | null
      input?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  function choose({ name, lat, lon }: FoundPlace) {
    choosePlace({ name, lat, lon })
    onChosen()
  }

  return (
    <View style={{ flex: 1, gap: 16 }}>
      <Row>
        <FindField
          query={query}
          onChange={setQuery}
          label="Find a place"
          placeholder="Town, area or station"
          ref={field}
          autoFocus={Platform.OS !== 'web'}
          autoCapitalize="words"
        />
      </Row>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: 16, paddingBottom: 16 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <Results search={search} query={settled} onChoose={choose} />

        <Column gap="xs">
          <Typography variant="bodySmall" color={muted}>
            Only the words you type go to Photon. The place you choose stays on
            this device.
          </Typography>
          <Typography variant="bodySmall" color={muted}>
            {'Search by '}
            <SourceLink href={PLACE_SOURCE_URL}>Photon</SourceLink>
            {', with data © '}
            <SourceLink href={OSM_COPYRIGHT_URL}>
              OpenStreetMap contributors
            </SourceLink>
            .
          </Typography>
        </Column>
      </ScrollView>
    </View>
  )
}

interface ResultsProps {
  search: PlaceSearch
  query: string
  onChoose: (place: FoundPlace) => void
}

function Results({ search, query, onChoose }: ResultsProps) {
  const theme = useTheme()
  const muted = theme.colors.onSurfaceVariant

  if (search.status === 'idle') {
    return <Hint>Type two letters or more.</Hint>
  }
  if (search.status === 'failed') {
    return <Hint>The search failed. Check the connection, then try again.</Hint>
  }
  if (search.places.length === 0) {
    return (
      <Hint>
        {search.status === 'searching'
          ? 'Searching…'
          : `No place called “${query}”. Try a larger town near it.`}
      </Hint>
    )
  }

  return (
    <List>
      {search.places.map((place) => (
        <ListItem
          key={place.key}
          headlineText={place.name}
          supportingText={place.region}
          leadingContent={
            <Icon source="map-marker-outline" size={24} color={muted} />
          }
          onPress={() => onChoose(place)}
        />
      ))}
    </List>
  )
}

function Hint({ children }: { children: string }) {
  const theme = useTheme()

  return (
    <Typography variant="bodyMedium" color={theme.colors.onSurfaceVariant}>
      {children}
    </Typography>
  )
}

function SourceLink({ href, children }: { href: string; children: string }) {
  const theme = useTheme()

  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener"
      // A nested `Text` gets the font of its parent, but the web gives an
      // `<a>` its own blue.
      style={{ color: theme.colors.primary, textDecorationLine: 'underline' }}
    >
      {children}
    </Link>
  )
}
