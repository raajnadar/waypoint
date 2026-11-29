import type { Metadata } from 'expo-server'
import { formatHours, type Trek } from './types'

export const SITE_NAME = 'Waypoint'

/** Where GitHub Pages serves the web build. Link previews need absolute URLs. */
export const SITE_URL = 'https://raajnadar.github.io/waypoint'

export function pageTitle(name: string) {
  return `${name} · ${SITE_NAME}`
}

/**
 * The one-line summary a search result or a link preview shows for a trek.
 * It describes the usual route.
 */
export function trekDescription(trek: Trek) {
  const [route] = trek.routes
  return `${trek.subtitle}. ${trek.elevationM} m, ${route.difficulty} grade, ${formatHours(route.ascentHours)} up from ${route.baseVillage}.`
}

interface PageMetadataInput {
  name: string
  description: string
  /** The route path from the app root, such as `/trek/kalsubai`. */
  path: string
  /** A remote URL. A crawler fetches it, so a `data:` URI doesn't work. */
  image?: string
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
  const images = image ? [image] : undefined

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
      images,
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      images,
    },
  }
}
