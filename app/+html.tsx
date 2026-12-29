import {
  entranceGuardCss,
  entranceGuardNoscriptCss,
} from '@rootnative/inertia/static-export'
import { useServerDocumentContext } from 'expo-router/html'
import type { PropsWithChildren } from 'react'
import { analyticsScript } from '../src/data/analytics'
import { SITE_NAME, SITE_URL } from '../src/data/site'
import { KEY, SHEET_PENDING } from '../src/theme/savedMode'
import { CONTOUR } from '../src/theme/survey'

/**
 * The HTML shell for the web build.
 *
 * `ScrollViewStyleReset` from `expo-router/html` is deliberately absent: it
 * pins the page with `body { overflow: hidden }`, which is right for a
 * `ScrollView` app and wrong for this one, which scrolls the document. See
 * `pageScroll` for the second half of that change and `PAGE_FILL` for the third.
 *
 * It also carries the Inertia entrance guard. The export is static, so a
 * `Motion.*` with `initial` is written into the HTML at its pre-animation
 * value: without the guard the page is a blank sheet for any visitor whose
 * bundle never runs, and nothing reports it.
 */
export default function Html({ children }: PropsWithChildren) {
  const { htmlAttributes, headNodes, bodyAttributes, bodyNodes } =
    useServerDocumentContext()

  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no"
        />
        <style id="document-scroll" dangerouslySetInnerHTML={{ __html: CSS }} />

        <link rel="manifest" href={`${BASE_URL}/manifest.webmanifest`} />
        {/* Without `sizes`, Chrome takes the ICO and not the SVG. */}
        <link rel="icon" href={`${BASE_URL}/favicon.ico`} sizes="32x32" />
        <link
          rel="icon"
          href={`${BASE_URL}/favicon.svg`}
          type="image/svg+xml"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: STRUCTURED_DATA }}
        />
        {/* The light paper of `survey.ts`, the first sheet on the web. */}
        <meta name="theme-color" content={CONTOUR.light.paper} />
        {/*
          Runs before the first paint, so it must come after the meta it
          changes and stay inline.
        */}
        <script dangerouslySetInnerHTML={{ __html: NIGHT_SHEET }} />
        <link
          rel="apple-touch-icon"
          href={`${BASE_URL}/icons/apple-touch-icon.png`}
        />

        {/*
          Only the export registers the worker. In development it would keep
          old bundles, and Metro serves new ones on each change.
        */}
        {process.env.NODE_ENV === 'production' ? (
          <script dangerouslySetInnerHTML={{ __html: REGISTER_WORKER }} />
        ) : null}

        {/*
          Reveals the pre-rendered content if the bundle has not taken over in
          four seconds. The first `Motion.*` to mount stamps
          `data-inertia-ready` on `<html>`, which stands the guard down.
        */}
        <style dangerouslySetInnerHTML={{ __html: entranceGuardCss() }} />

        {/* With scripting off there is nothing to wait for. */}
        <noscript>
          <style
            dangerouslySetInnerHTML={{ __html: entranceGuardNoscriptCss }}
          />
        </noscript>

        {/*
          From Expo SDK 58 the renderer gives the styles, the CSS and the
          JavaScript bundles to this shell. Without these nodes the page does
          not hydrate.
        */}
        {headNodes}
        <script dangerouslySetInnerHTML={{ __html: analyticsScript() }} />
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  )
}

/**
 * `experiments.baseUrl` in `app.json`, if one is set. GitHub Pages serves the
 * export from the domain root, so the value is empty now. Metro serves the app
 * and `public/` from the root, so the development page uses no prefix.
 */
const BASE_URL =
  process.env.NODE_ENV === 'production' ? (process.env.EXPO_BASE_URL ?? '') : ''

/**
 * The site name and the logo for search results. Google reads the name from
 * `WebSite` and the logo from `Organization`.
 */
const STRUCTURED_DATA = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icons/icon-512.png`,
    },
  ],
})

/**
 * Registers `public/sw.js` after the page loads, so the worker's downloads
 * don't compete with the first visit.
 */
const REGISTER_WORKER = `
if ('serviceWorker' in navigator) {
  addEventListener('load', function () {
    navigator.serviceWorker.register('${BASE_URL}/sw.js', { scope: '${BASE_URL}/' })
  })
}
`

/**
 * The export is the day sheet, and the bundle can take seconds to load on a
 * phone. For a dark visitor, this paints the night paper and hides the page
 * until `ThemeModeProvider` applies the dark mode. The same rule as
 * `loadMode`: a saved mode first, then the OS scheme.
 *
 * The timeout shows the page if the bundle never runs: a day sheet is better
 * than an empty one.
 */
const NIGHT_SHEET = `
try {
  var mode = localStorage.getItem('${KEY}');
  var dark = mode === 'dark' ||
    (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  if (dark) {
    var html = document.documentElement;
    html.setAttribute('${SHEET_PENDING}', '');
    html.style.backgroundColor = '${CONTOUR.dark.paper}';
    document.querySelector('meta[name="theme-color"]')
      .setAttribute('content', '${CONTOUR.dark.paper}');
    setTimeout(function () { html.removeAttribute('${SHEET_PENDING}') }, 8000);
  }
} catch (e) {}
`

/**
 * Lets the page grow instead of pinning it to the window.
 *
 * The depth selectors are unavoidable. Between `#root` and the screen sit five
 * `flex: 1` boxes that no prop reaches — two from `AppContainer`, one from
 * `react-native-screens`, two from the navigator — and each fixes its height
 * at one window. A `position: sticky` child cannot leave its containing block,
 * so the whole chain must grow or the AppBar stops sticking.
 *
 * `ThemeModeProvider` sets the `html` background colour, because it follows
 * the theme. The day paper here covers the time before the bundle runs.
 */
const CSS = `
html{background-color:${CONTOUR.light.paper}}
html[${SHEET_PENDING}] #root{visibility:hidden}
html,body{height:auto;min-height:100%;margin:0}
body{overflow:visible}
#root{display:flex;flex-direction:column;min-height:100%}
#root>div,
#root>div>div,
#root>div>div>div,
#root>div>div>div>div,
#root>div>div>div>div>div{
position:relative;
flex:1 0 auto;
min-height:100vh;
}
`
