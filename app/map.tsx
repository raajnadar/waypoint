import { AppBar, Column, Layout, Row, Typography } from '@rootnative/components'
import { useTheme } from '@rootnative/core'
import { router } from 'expo-router'
import Head from 'expo-router/head'
import { LampToggle } from '../src/components/LampToggle'
import { PageScroll, usePageScroll } from '../src/components/pageScroll'
import { SettingsMenu, SettingsMenuHost } from '../src/components/SettingsMenu'
import { SheetIndex, SheetLegend } from '../src/components/SheetIndex'
import {
  PAGE_FILL,
  useSheetBarInset,
  useSheetContentStyle,
  useSheetHeaderHeights,
  useSheetHeaderSurface,
} from '../src/components/sheetLayout'
import { pageMetadata, pageTitle } from '../src/data/site'
import { position } from '../src/data/types'
import { useTreks } from '../src/data/useTreks'

const TITLE = 'Index to sheets'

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
  const theme = useTheme()
  const { treks } = useTreks()
  const scroll = usePageScroll()
  const contentStyle = useSheetContentStyle(20)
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
              onBackPress={router.back}
              style={[headerSurface, barInset]}
              containerColor="transparent"
              trailing={
                <Row gap="xs" align="center">
                  <LampToggle />
                  <SettingsMenu />
                </Row>
              }
            />
          }
        >
          <Column gap="xs">
            <Typography variant="labelSmall" color={theme.colors.primary}>
              SURVEY OF INDIA · 1:50,000 SERIES · {plotted} OF {treks.length}{' '}
              TREKS PLOTTED
            </Typography>
            <Typography
              variant="bodySmall"
              color={theme.colors.onSurfaceVariant}
            >
              Each cell is one sheet, 15′ of latitude by 15′ of longitude. Touch
              a station to open its trek.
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
