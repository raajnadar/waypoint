import type { Metadata } from 'expo-server'
import { formatHours, type Route, type Trek } from './types'

export const SITE_NAME = 'Waypoint'

/** Where GitHub Pages serves the web build. Link previews need absolute URLs. */
export const SITE_URL = 'https://waypoint.raajnadar.in'

export function pageTitle(name: string) {
  return `${name} · ${SITE_NAME}`
}

/**
 * The one-line summary a search result or a link preview shows for a trek.
 * It describes the usual route unless you give a route.
 */
export function trekDescription(trek: Trek, route: Route = trek.routes[0]) {
  return `${trek.subtitle}. ${trek.elevationM} m, ${route.difficulty} grade, ${formatHours(route.ascentHours)} up from ${route.baseVillage}.`
}

/**
 * The public address of a trek page. A native share sends it too, so a
 * reader without the app opens the same route on the web.
 */
export function trekUrl(trek: Trek, route: Route = trek.routes[0]) {
  const query = route.id === trek.routes[0].id ? '' : `?route=${route.id}`
  return `${SITE_URL}/trek/${trek.id}${query}`
}

/** The tags of a page that a search engine must not list. */
export function notFoundMetadata(name: string): Metadata {
  return { title: pageTitle(name), robots: 'noindex' }
}

interface PageMetadataInput {
  name: string
  description: string
  /** The route path from the app root, such as `/trek/kalsubai`. */
  path: string
  /** A remote URL. A crawler fetches it, so a `data:` URI doesn't work. */
  image?: string
}

/** The link preview of a page without a photo: the logo on the sheet paper. */
const LOGO_CARD = {
  url: `${SITE_URL}/og-image.png`,
  width: 1200,
  height: 630,
  alt: 'Waypoint: Sahyadri treks',
}

/**
 * The tags a crawler reads in the static HTML: title, description and link
 * preview. Only the static render runs `generateMetadata`, so each screen also
 * sets its title with `<Head>`, which a client navigation updates.
 */
export function pageMetadata({
  name,
  description,
  path,
  image,
}: PageMetadataInput): Metadata {
  const title = pageTitle(name)
  const url = `${SITE_URL}${path}`
  const preview = image ? { url: image } : LOGO_CARD

  return {
    title,
    description,
    // A filtered gallery is the same page, so the query string stays out.
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      type: 'website',
      images: [preview],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [preview.url],
    },
  }
}
