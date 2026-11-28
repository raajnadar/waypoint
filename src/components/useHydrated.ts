import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}

/**
 * False while the client hydrates a static web page, true after that.
 *
 * Put anything the static export can't know, such as the query string, behind
 * this. The first client render must repeat the server HTML. If it doesn't,
 * React throws that HTML away and renders the whole page again. The switch to
 * true is an ordinary update after hydration.
 *
 * On native, and for a screen that mounts after hydration, React never asks
 * for the server value, so this is true from the first render.
 */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
}
