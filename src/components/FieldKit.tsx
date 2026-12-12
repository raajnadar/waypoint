import { Button, IconButton, Row, Typography } from '@rootnative/components'
import { useTheme } from '@rootnative/core'
import { Motion, Presence } from '@rootnative/inertia'
import { Link } from 'expo-router'
import { useEffect, useState } from 'react'
import { AccessibilityInfo, Platform, Share } from 'react-native'
import { useBarButton } from './barButton'
import { Tip } from './Tip'

export interface Place {
  lat: number
  lon: number
  /** The name the maps app shows on the pin. */
  label: string
}

/**
 * A pin in the maps app of the platform. Android sends a `geo:` intent, so
 * the reader gets Google Maps or the maps app they chose.
 */
export function mapsUrl({ lat, lon, label }: Place) {
  const at = `${lat},${lon}`
  const name = encodeURIComponent(label)

  switch (Platform.OS) {
    case 'ios':
      return `https://maps.apple.com/?ll=${at}&q=${name}`
    case 'android':
      return `geo:${at}?q=${at}(${name})`
    default:
      return `https://www.google.com/maps/search/?api=1&query=${at}`
  }
}

const NEW_TAB = { target: '_blank', rel: 'noopener' }

/**
 * Opens `place` in a maps app. On the web it is an `<a>` with a new-tab
 * target, so `Link` leaves the click to the browser.
 */
export function MapsLink({
  place,
  children,
}: {
  place: Place
  children: string
}) {
  return (
    <Link href={mapsUrl(place)} asChild>
      <Button
        // The one filled button of the page: the reader's next step.
        variant="filled"
        // `square` rests at the theme corner, the same as the cards.
        shape="square"
        style={{ width: '100%' }}
        leadingIcon="map-marker-outline"
        hrefAttrs={NEW_TAB}
      >
        {children}
      </Button>
    </Link>
  )
}

/** How long the bar says the link is copied, in ms. */
const COPIED_FOR = 2000

interface ShareContent {
  title: string
  message: string
  url: string
}

/**
 * Shares a page through the share sheet of the platform. A browser with no
 * `navigator.share`, such as Firefox on a desktop, copies the link instead.
 *
 * The bar says so in place, not in a `Snackbar`. A snackbar needs a root
 * `PortalHost`, and on the web its overlay fills the whole document, not the
 * window, so the message would sit at the end of the page.
 */
export function ShareButton({ title, message, url }: ShareContent) {
  const theme = useTheme()
  const [copiedAt, setCopiedAt] = useState<number>()
  const barButton = useBarButton()

  useEffect(() => {
    if (copiedAt === undefined) return
    const timer = setTimeout(() => setCopiedAt(undefined), COPIED_FOR)
    return () => clearTimeout(timer)
  }, [copiedAt])

  async function share() {
    try {
      if (Platform.OS === 'web' && typeof navigator.share !== 'function') {
        await navigator.clipboard.writeText(url)
        setCopiedAt(Date.now())
        AccessibilityInfo.announceForAccessibility('Link copied')
        return
      }

      // Android shares only `message`, so the link goes in the text there.
      await Share.share(
        Platform.OS === 'android'
          ? { title, message: `${message}\n${url}` }
          : { title, message, url },
      )
    } catch {
      // The browser refuses a second share while its sheet is open, and a
      // clipboard write on a page that is not https. Neither has a remedy
      // the page can offer.
    }
  }

  return (
    <Row gap="sm" align="center">
      <Presence>
        {copiedAt === undefined ? null : (
          <Motion.View
            key="copied"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition="fold"
          >
            <Typography variant="labelSmall" color={theme.colors.primary}>
              Link copied
            </Typography>
          </Motion.View>
        )}
      </Presence>
      <Tip text="Share">
        <IconButton
          icon="share-variant-outline"
          {...barButton}
          accessibilityLabel="Share this trek"
          onPress={share}
        />
      </Tip>
    </Row>
  )
}
