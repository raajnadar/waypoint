import { useTheme } from '@rootnative/core'
import { AppBar, Button, Layout, Typography } from '@rootnative/material3'
import type { MaterialTheme } from '@rootnative/material3/theme'
import { Link } from 'expo-router'
import Head from 'expo-router/head'
import { goBack } from '../src/components/goBack'
import { PageScroll, usePageScroll } from '../src/components/pageScroll'
import {
  PAGE_FILL,
  PLATE_GAP,
  useSheetBarInset,
  useSheetContentStyle,
  useSheetHeaderHeights,
  useSheetHeaderSurface,
} from '../src/components/sheetLayout'
import { pageTitle } from '../src/data/site'

const TITLE = 'Page not found'

/**
 * The page of an unknown address. GitHub Pages serves it as `404.html`.
 *
 * The static export doesn't call `generateMetadata` for this route, so
 * `scripts/seo/not-found-head.mjs` writes the title and a `noindex` into the
 * file. Change the title in both places.
 */
export default function NotFoundScreen() {
  const theme = useTheme<MaterialTheme>()
  const scroll = usePageScroll()
  const contentStyle = useSheetContentStyle(PLATE_GAP)
  const barInset = useSheetBarInset(contentStyle, { leading: true })
  const headerHeights = useSheetHeaderHeights('small')
  const headerSurface = useSheetHeaderSurface(scroll.scrollY)

  return (
    <Layout immersive style={PAGE_FILL}>
      <Head>
        <title>{pageTitle(TITLE)}</title>
      </Head>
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
          />
        }
      >
        <Typography variant="bodyMedium" color={theme.colors.onSurfaceVariant}>
          This address has no page. You can find each trek in the list.
        </Typography>
        <Link href="/" replace asChild>
          <Button
            variant="filled"
            shape="square"
            style={{ alignSelf: 'flex-start' }}
          >
            See all treks
          </Button>
        </Link>
      </PageScroll>
    </Layout>
  )
}
