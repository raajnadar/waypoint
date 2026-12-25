import { Button } from '@rootnative/components'
import { Dialog } from '@rootnative/components/dialog'
import { Portal, PortalHost } from '@rootnative/components/portal'
import { useTheme } from '@rootnative/core'
import type { ReactNode } from 'react'
import { StyleSheet, type ViewStyle } from 'react-native'
import { OVERLAY_HOST } from './Tip'

const DIALOG_HOST: ViewStyle = {
  ...StyleSheet.absoluteFill,
  pointerEvents: 'box-none',
}

/** The text button under the content brings space of its own. */
const CONTENT: ViewStyle = { paddingBottom: 8 }

interface WindowDialogProps {
  visible: boolean
  onClose: () => void
  title: string
  closeLabel: string
  maxWidth: number
  /** A second button, before the one that closes the dialog. */
  action?: ReactNode
  children: ReactNode
}

/**
 * A dialog in the centre of the window, for the web.
 *
 * `Dialog` takes no host name, and on the web the root host is as tall as the
 * page. A root host inside the window host centres it in the window.
 */
export function WindowDialog({
  visible,
  onClose,
  title,
  closeLabel,
  maxWidth,
  action,
  children,
}: WindowDialogProps) {
  const theme = useTheme()

  return (
    <Portal hostName={OVERLAY_HOST}>
      <PortalHost style={DIALOG_HOST}>
        <Dialog
          visible={visible}
          onDismiss={onClose}
          containerColor={theme.colors.surfaceContainerLow}
          style={{
            borderWidth: 1,
            borderColor: theme.colors.outline,
            maxWidth,
          }}
        >
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Content style={CONTENT}>{children}</Dialog.Content>
          <Dialog.Actions>
            {action}
            <Button variant="text" onPress={onClose}>
              {closeLabel}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </PortalHost>
    </Portal>
  )
}
