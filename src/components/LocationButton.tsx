import { IconButton } from '@rootnative/components'
import { useTheme } from '@rootnative/core'
import { locate, useHere, type Here } from '../data/here'
import { useBarButton } from './barButton'
import { Tip } from './Tip'

interface Face {
  icon: string
  tip: string
  label: string
}

const FACE: Record<Here['status'], Face> = {
  unknown: {
    icon: 'map-marker-account-outline',
    tip: 'Use my location',
    label: 'Use my location',
  },
  finding: {
    icon: 'map-marker-radius-outline',
    tip: 'Finding you…',
    label: 'Finding your location',
  },
  found: {
    icon: 'map-marker-account',
    tip: 'Location on',
    label: 'Location on. Find my location again',
  },
  denied: {
    icon: 'map-marker-off-outline',
    tip: 'Location is off',
    label: 'Location is off. Allow it',
  },
  failed: {
    icon: 'map-marker-question-outline',
    tip: 'No location. Try again',
    label: 'No location found. Try again',
  },
}

/**
 * Asks for the reader's position from the top bar. With it, each plate shows
 * how far its base village is, and a trek page gives directions to it.
 */
export function LocationButton() {
  const theme = useTheme()
  const barButton = useBarButton()
  const here = useHere()
  const face = FACE[here.status]

  return (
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
        onPress={locate}
      />
    </Tip>
  )
}
