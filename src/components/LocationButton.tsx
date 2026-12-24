import { IconButton } from '@rootnative/components'
import { Menu } from '@rootnative/components/menu'
import { useTheme } from '@rootnative/core'
import { useState } from 'react'
import { locate, useHere, type Here } from '../data/here'
import { useBarButton } from './barButton'
import { PlacePicker } from './PlacePicker'
import { useChosenItem } from './SettingsMenu'
import { OVERLAY_HOST, Tip } from './Tip'

interface Face {
  icon: string
  tip: string
  /** What the button says to a screen reader: the state, then a menu opens. */
  label: string
}

function faceOf(here: Here): Face {
  switch (here.status) {
    case 'unknown':
      return {
        icon: 'map-marker-account-outline',
        tip: 'Set my location',
        label: 'Set my location',
      }
    case 'finding':
      return {
        icon: 'map-marker-radius-outline',
        tip: 'Finding you…',
        label: 'Location: finding you',
      }
    case 'found':
      return here.place
        ? {
            icon: 'map-marker-account',
            tip: `From ${here.place}`,
            label: `Location: ${here.place}`,
          }
        : {
            icon: 'map-marker-account',
            tip: 'Location on',
            label: 'Location: on',
          }
    case 'denied':
      return {
        icon: 'map-marker-off-outline',
        tip: 'Location is off',
        label: 'Location: off',
      }
    case 'failed':
      return {
        icon: 'map-marker-question-outline',
        tip: 'No location',
        label: 'Location: not found',
      }
  }
}

/** Under "Use my location": what the device gave the last time. */
const DEVICE_STATE: Partial<Record<Here['status'], string>> = {
  finding: 'Finding you…',
  denied: 'Location is off',
  failed: 'No location found. Try again',
}

/** An item label has one line, and the 280 of the menu cuts it at large text. */
const MENU_MAX_WIDTH = 340

/**
 * Sets the reader's start from the top bar: the position of the device, or a
 * place they type. With it, each plate shows how far its base village is,
 * and a trek page gives directions to it.
 */
export function LocationButton() {
  const theme = useTheme()
  const barButton = useBarButton()
  const here = useHere()
  const face = faceOf(here)
  const place = here.status === 'found' ? here.place : undefined
  const fromDevice = here.status === 'found' && !place

  const chosen = useChosenItem()
  const [choosing, setChoosing] = useState(false)

  return (
    <>
      <Menu
        variant="vertical"
        align="end"
        offset={4}
        hostName={OVERLAY_HOST}
        style={{
          borderWidth: 1,
          borderColor: theme.colors.outline,
          maxWidth: MENU_MAX_WIDTH,
        }}
        anchor={
          <Tip text={face.tip}>
            <IconButton
              {...barButton}
              icon={face.icon}
              containerColor={
                here.status === 'found'
                  ? theme.colors.secondaryContainer
                  : barButton.containerColor
              }
              accessibilityLabel={face.label}
            />
          </Tip>
        }
      >
        <Menu.Item
          label="Use my location"
          leadingIcon="crosshairs-gps"
          supportingText={fromDevice ? 'On' : DEVICE_STATE[here.status]}
          selected={fromDevice}
          {...(fromDevice ? chosen : null)}
          onPress={locate}
        />
        <Menu.Item
          label="Choose a place"
          leadingIcon="map-search-outline"
          supportingText={place ?? 'A town, an area or a station'}
          selected={place !== undefined}
          {...(place !== undefined ? chosen : null)}
          onPress={() => setChoosing(true)}
        />
      </Menu>
      <PlacePicker visible={choosing} onClose={() => setChoosing(false)} />
    </>
  )
}
