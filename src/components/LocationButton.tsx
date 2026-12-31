import { useTheme } from '@rootnative/core'
import { IconButton } from '@rootnative/material3'
import type { MaterialTheme } from '@rootnative/material3/theme'
import { useRef, useState, type ComponentRef } from 'react'
import { View } from 'react-native'
import { useHere, type Here } from '../data/here'
import { useBarButton } from './barButton'
import { PlacePicker } from './PlacePicker'
import { Tip } from './Tip'

interface Face {
  icon: string
  tip: string
  /** What the button says to a screen reader: the state of the location. */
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

/**
 * Sets the reader's start from the top bar: the position of the device, or a
 * place they type. With it, each plate shows how far its base village is,
 * and a trek page gives directions to it.
 */
export function LocationButton() {
  const theme = useTheme<MaterialTheme>()
  const barButton = useBarButton()
  const here = useHere()
  const face = faceOf(here)
  const [open, setOpen] = useState(false)
  const anchor = useRef<ComponentRef<typeof View>>(null)

  return (
    <>
      <View ref={anchor}>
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
            aria-expanded={open}
            onPress={() => setOpen(!open)}
          />
        </Tip>
      </View>
      <PlacePicker
        visible={open}
        onClose={() => setOpen(false)}
        anchor={anchor}
      />
    </>
  )
}
