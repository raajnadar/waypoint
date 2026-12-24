import { AppBar, Column, Layout, Row, Typography } from '@rootnative/components'
import { Icon } from '@rootnative/components/icon'
import { List, ListItem } from '@rootnative/components/list'
import { useTheme } from '@rootnative/core'
import { Link } from 'expo-router'
import Head from 'expo-router/head'
import { useState } from 'react'
import { FindField } from '../src/components/FindField'
import { goBack } from '../src/components/goBack'
import { PageScroll, usePageScroll } from '../src/components/pageScroll'
import { SettingsMenuHost } from '../src/components/SettingsMenu'
import {
  PAGE_FILL,
  useSheetBarInset,
  useSheetContentStyle,
  useSheetHeaderHeights,
  useSheetHeaderSurface,
} from '../src/components/sheetLayout'
import { useSettledText } from '../src/components/useSettledText'
import { choosePlace } from '../src/data/here'
import {
  OSM_COPYRIGHT_URL,
  PLACE_SOURCE_URL,
  usePlaceSearch,
  type FoundPlace,
  type PlaceSearch,
} from '../src/data/places'
import { pageMetadata, pageTitle } from '../src/data/site'

const TITLE = 'Choose a place'

export function generateMetadata() {
  return pageMetadata({
    name: TITLE,
    description:
      'Choose where you start from, to see how far each trek is and how to get there.',
    path: '/place',
  })
}

/** A list wider than this is mostly empty. */
const PLACE_MAX_WIDTH = 640

/** How long the field must stay still before the app asks Photon. */
const SEARCH_SETTLE_MS = 300

/**
 * The reader types where they start from, and picks it from a list. The app
 * then measures and routes from that place, as from a position of the device.
 */
export default function PlaceScreen() {
  const theme = useTheme()
  const muted = theme.colors.onSurfaceVariant
  const scroll = usePageScroll()
  const contentStyle = useSheetContentStyle(16, PLACE_MAX_WIDTH)
  const barInset = useSheetBarInset(contentStyle, { leading: true })
  const headerHeights = useSheetHeaderHeights('small')
  const headerSurface = useSheetHeaderSurface(scroll.scrollY)
  const [query, setQuery] = useState('')
  const settled = useSettledText(query.trim(), SEARCH_SETTLE_MS)
  const search = usePlaceSearch(settled)

  function choose({ name, lat, lon }: FoundPlace) {
    choosePlace({ name, lat, lon })
    goBack()
  }

  return (
    <Layout immersive style={PAGE_FILL}>
      <Head>
        <title>{pageTitle(TITLE)}</title>
      </Head>
      <SettingsMenuHost>
        <PageScroll
          scroll={scroll}
          contentStyle={contentStyle}
          headerHeights={headerHeights}
          pressWithKeyboard
          header={
            <AppBar
              insetTop
              title={TITLE}
              canGoBack
              onBackPress={goBack}
              style={[headerSurface, barInset]}
              containerColor="transparent"
            />
          }
        >
          <Row>
            <FindField
              query={query}
              onChange={setQuery}
              label="Find a place"
              placeholder="Town, area or station"
              autoFocus
              autoCapitalize="words"
            />
          </Row>

          <Results search={search} query={settled} onChoose={choose} />

          <Column gap="xs">
            <Typography variant="bodySmall" color={muted}>
              Only the words you type go to Photon. The place you choose stays
              on this device.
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
        </PageScroll>
      </SettingsMenuHost>
    </Layout>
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
