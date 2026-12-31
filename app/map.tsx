import { useTheme } from '@rootnative/core'
import { AppBar, Column, Layout, Typography } from '@rootnative/material3'
import type { MaterialTheme } from '@rootnative/material3/theme'
import Head from 'expo-router/head'
import { View, type ViewStyle } from 'react-native'
import { goBack } from '../src/components/goBack'
import { PageScroll, usePageScroll } from '../src/components/pageScroll'
import { SettingsMenu, SettingsMenuHost } from '../src/components/SettingsMenu'
import { SheetIndex, SheetLegend } from '../src/components/SheetIndex'
import {
  PAGE_FILL,
  PLATE_GAP,
  useSheetBarInset,
  useSheetContentStyle,
  useSheetHeaderHeights,
  useSheetHeaderSurface,
} from '../src/components/sheetLayout'
import { pageMetadata, pageTitle } from '../src/data/site'
import { position } from '../src/data/types'
import { useTreks } from '../src/data/useTreks'

const TITLE = 'Map'

/**
 * The bar centres a slot narrower than 48. This fills it, and puts the button
 * on the edge of the map.
 */
const LONE_BUTTON: ViewStyle = { width: 48, alignItems: 'flex-end' }

export function generateMetadata() {
  return pageMetadata({
    name: TITLE,
    description:
      'Every trek in the Sahyadri, plotted on the Survey of India 1:50,000 sheet index.',
    path: '/map',
  })
}

/**
 * Every route on one sheet index, so the reader sees where the routes lie
 * relative to each other, which the gallery cannot show.
 */
export default function IndexMapScreen() {
  const theme = useTheme<MaterialTheme>()
  const { treks } = useTreks()
  const scroll = usePageScroll()
  const contentStyle = useSheetContentStyle(PLATE_GAP)
  const barInset = useSheetBarInset(contentStyle, { leading: true })
  const headerHeights = useSheetHeaderHeights('small')
  const headerSurface = useSheetHeaderSurface(scroll.scrollY)

  const plotted = treks.filter((trek) => position(trek)).length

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
          header={
            <AppBar
              insetTop
              title={TITLE}
              canGoBack
              onBackPress={goBack}
              style={[headerSurface, barInset]}
              containerColor="transparent"
              trailing={
                <View style={LONE_BUTTON}>
                  <SettingsMenu />
                </View>
              }
            />
          }
        >
          <Column gap="xs">
            <Typography variant="labelSmall" color={theme.colors.primary}>
              {plotted} of {treks.length} treks on the map
            </Typography>
            <Typography
              variant="bodySmall"
              color={theme.colors.onSurfaceVariant}
            >
              Touch a trek on the map to open it.
            </Typography>
          </Column>

          <SheetIndex
            treks={treks}
            // `via` stops the detail from growing its photo out of the gallery
            // plate hidden under this screen — see `app/trek/[id].tsx`.
            hrefFor={(trek) => `/trek/${trek.id}?via=map`}
            footer={<SheetLegend />}
          />
        </PageScroll>
      </SettingsMenuHost>
    </Layout>
  )
}
