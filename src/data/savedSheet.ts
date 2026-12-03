import { keepForOffline } from '../offline/serviceWorker'
import type { SavedSheet, TrekData } from './types'
import { enrichmentUrls, USER_AGENT } from './wikipedia'

/**
 * The web keeps no copy of its own. The service worker in `public/sw.js`
 * serves its cached answers when the network fails, so the usual fetch path
 * gets the saved data.
 */
export async function loadSavedSheet(): Promise<SavedSheet | null> {
  return null
}

/** Tells the service worker which answers make up the current sheet. */
export async function saveSheet(sheet: SavedSheet): Promise<TrekData> {
  const photos = Object.values(sheet.enrichment).flatMap((entry) =>
    entry.imageSource ? [{ url: entry.imageSource }] : [],
  )
  const pages = enrichmentUrls(sheet.treks.map((trek) => trek.wikiTitle)).map(
    (url) => ({ url, headers: { 'Api-User-Agent': USER_AGENT } }),
  )

  keepForOffline([{ url: sheet.source }, ...pages, ...photos])
  return { treks: sheet.treks, enrichment: sheet.enrichment }
}
