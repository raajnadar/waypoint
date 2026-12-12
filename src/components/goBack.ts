import { router } from 'expo-router'

/**
 * Goes back, or to the Home screen when this screen is the first one. A
 * reload or a shared link opens a trek with no screen under it, and
 * `router.back` then does nothing.
 */
export function goBack() {
  if (router.canGoBack()) router.back()
  else router.replace('/')
}
