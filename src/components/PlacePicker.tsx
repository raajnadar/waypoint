import { useTheme } from '@rootnative/core'
import { Column, IconButton, Row, Typography } from '@rootnative/material3'
import { BottomSheet } from '@rootnative/material3/bottom-sheet'
import { Icon } from '@rootnative/material3/icon'
import { List, ListItem } from '@rootnative/material3/list'
import type { MaterialTheme } from '@rootnative/material3/theme'
import { Link } from 'expo-router'
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from 'react'
import {
  Keyboard,
  Platform,
  ScrollView,
  View,
  type TextInput,
} from 'react-native'
import { choosePlace, locate, useHere, type Here } from '../data/here'
import {
  OSM_COPYRIGHT_URL,
  PLACE_SOURCE_URL,
  usePlaceSearch,
  type FoundPlace,
  type PlaceSearch,
} from '../data/places'
import { useBarButton } from './barButton'
import { FindField } from './FindField'
import { useWideSheet } from './sheetLayout'
import { OVERLAY_HOST, Tip } from './Tip'
import { useSettledText } from './useSettledText'
import { PANEL_PADDING, WindowPanel } from './WindowPanel'

const TITLE = 'Your location'

const USE_MY_LOCATION = 'Use my location'

/** Under the field, until the device gives a position. */
const DEVICE_HINT: Partial<Record<Here['status'], string>> = {
  finding: 'Finding you…',
  denied: 'Location is off. Allow it for this app, or type a place.',
  failed: 'No location found. Try again, or type a place.',
}

/** How long the field must stay still before the app asks Photon. */
const SEARCH_SETTLE_MS = 300

/**
 * A fixed height, so the sheet doesn't move when results come. The height is
 * a part of the space above the keyboard. A phone browser doesn't report its
 * keyboard, and this puts the field near the top, clear of it.
 */
const SHEET_SNAP_POINTS: ['90%'] = ['90%']

const PANEL_WIDTH = 380 + 2 * PANEL_PADDING

/** The search in the panel. Fixed for the same reason as the sheet. */
const PANEL_BODY_HEIGHT = 340

interface PlacePickerProps {
  visible: boolean
  onClose: () => void
  /** The box of the button that opens it. */
  anchor: RefObject<ComponentRef<typeof View> | null>
}

/**
 * The reader sets where they start from: the position of the device, or a
 * place they type and pick from a list. The app measures and routes from it.
 *
 * A sheet from the bottom, or a panel under the button on a wide web window.
 */
export function PlacePicker({ visible, onClose, anchor }: PlacePickerProps) {
  const wide = useWideSheet()

  function close() {
    if (Platform.OS !== 'web') Keyboard.dismiss()
    onClose()
  }

  if (Platform.OS === 'web' && wide) {
    return (
      <WindowPanel
        visible={visible}
        onClose={close}
        title={TITLE}
        anchor={anchor}
        width={PANEL_WIDTH}
      >
        <View style={{ height: PANEL_BODY_HEIGHT }}>
          <LocationPanel onDone={close} focusSearch />
        </View>
      </WindowPanel>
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
        <LocationPanel onDone={close} />
      </View>
    </BottomSheet>
  )
}

interface LocationPanelProps {
  onDone: () => void
  /** Not for the sheet: a phone keyboard there would hide half the choices. */
  focusSearch?: boolean
}

/** Mounts with each opening, so each search starts empty. */
function LocationPanel({ onDone, focusSearch = false }: LocationPanelProps) {
  const theme = useTheme<MaterialTheme>()
  const muted = theme.colors.onSurfaceVariant
  const [query, setQuery] = useState('')
  const settled = useSettledText(query.trim(), SEARCH_SETTLE_MS)
  const search = usePlaceSearch(settled)
  const device = useDeviceStart(onDone)
  const barButton = useBarButton()
  const field = useRef<ComponentRef<typeof TextInput>>(null)

  // The panel takes the focus when it opens, and that is after `autoFocus`.
  // The field takes it in the next frame.
  useEffect(() => {
    if (!focusSearch) return
    const frame = requestAnimationFrame(() => {
      const input = field.current as unknown as HTMLElement | null
      input?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [focusSearch])

  function choose({ name, lat, lon }: FoundPlace) {
    choosePlace({ name, lat, lon })
    onDone()
  }

  return (
    <View style={{ flex: 1, gap: 16 }}>
      <Row gap={8} align="center">
        <FindField
          query={query}
          onChange={setQuery}
          label="Find a place"
          placeholder="Town, area or station"
          ref={field}
          autoCapitalize="words"
        />
        <Tip text={USE_MY_LOCATION}>
          <IconButton
            {...barButton}
            icon="crosshairs-gps"
            iconColor={theme.colors.primary}
            accessibilityLabel={USE_MY_LOCATION}
            aria-busy={device.status === 'finding'}
            onPress={() => {
              setQuery('')
              device.find()
            }}
          />
        </Tip>
      </Row>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: 16, paddingBottom: 16 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {query ? (
          <Results search={search} query={settled} onChoose={choose} />
        ) : (
          <>
            <StartRow />
            <View aria-live="polite">
              <Hint>
                {DEVICE_HINT[device.status] ??
                  'Type a place, or use the button beside the field to find you.'}
              </Hint>
            </View>
          </>
        )}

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

/** Calls `onFound` on a fix. `status` says why there is none. */
function useDeviceStart(onFound: () => void) {
  const here = useHere()
  const [attempt, setAttempt] = useState<'finding' | 'denied' | 'failed'>()
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  async function find() {
    setAttempt('finding')
    const result = await locate()
    if (!mounted.current) return
    setAttempt(result === 'found' ? undefined : result)
    if (result === 'found') onFound()
  }

  return { status: attempt ?? here.status, find }
}

/** The start the app uses now. */
function StartRow() {
  const theme = useTheme<MaterialTheme>()
  const here = useHere()
  if (here.status !== 'found') return null
  const { primary } = theme.colors

  return (
    <ListItem
      headlineText={here.place ?? 'Your location'}
      supportingText={here.place ? 'The place you chose' : 'From this device'}
      leadingContent={
        <Icon
          source={here.place ? 'map-marker-account' : 'crosshairs-gps'}
          size={24}
          color={primary}
        />
      }
      trailingContent={<Icon source="check" size={24} color={primary} />}
      style={{
        borderWidth: 1,
        borderColor: primary,
        borderRadius: theme.shape.cornerMedium,
      }}
    />
  )
}

interface ResultsProps {
  search: PlaceSearch
  query: string
  onChoose: (place: FoundPlace) => void
}

function Results({ search, query, onChoose }: ResultsProps) {
  const theme = useTheme<MaterialTheme>()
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
  const theme = useTheme<MaterialTheme>()

  return (
    <Typography variant="bodyMedium" color={theme.colors.onSurfaceVariant}>
      {children}
    </Typography>
  )
}

function SourceLink({ href, children }: { href: string; children: string }) {
  const theme = useTheme<MaterialTheme>()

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
