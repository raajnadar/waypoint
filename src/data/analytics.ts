import { SITE_URL } from './site'

/**
 * The PostHog project of raajnadar.in and its subdomains. The `$host` of an
 * event tells the sites apart.
 */
const POSTHOG_TOKEN = 'phc_zzqPB2s6iXzvtCVvUAR8MXUjtQWrYXtBdicx4QvWaY2h'

/** The attributes that hold text for a person, not for the browser. */
const TEXT_ATTRIBUTES = [
  'aria-label',
  'aria-description',
  'aria-valuetext',
  'title',
  'alt',
  'placeholder',
]

/**
 * PostHog keeps its ID in `localStorage`, with no cookie, so a reader who
 * comes back on another day counts once.
 *
 * The reader's position must not leave the page. A trek card shows the
 * distance from it, in its text and in its label, and the location button
 * names the place. So a click event has no text and none of
 * `TEXT_ATTRIBUTES`, and session replay stays off. The `href` of a link stays
 * in the event: it tells which trek or which site the reader opened.
 *
 * The directions link is the exception. `directionsUrl` in `FieldKit` writes
 * the reader's start into its `href`, as `origin=` or `saddr=`, so a click on
 * it sends no event. Change the two together.
 */
const POSTHOG_CONFIG = {
  api_host: 'https://eu.i.posthog.com',
  defaults: '2026-08-30',
  persistence: 'localStorage',
  capture_pageview: false,
  autocapture: {
    // A list here replaces the two defaults of the SDK, so they stay in it.
    css_selector_ignorelist: [
      '.ph-no-autocapture',
      '[data-ph-no-autocapture]',
      'a[href*="origin="]',
      'a[href*="saddr="]',
    ],
    element_attribute_ignorelist: TEXT_ATTRIBUTES,
  },
  mask_all_text: true,
  disable_session_recording: true,
}

const SDK_URL = 'https://eu-assets.i.posthog.com/static/array.js'

const HUMAN_SIGNALS = [
  'pointerdown',
  'pointermove',
  'keydown',
  'touchstart',
  'wheel',
]

/**
 * The inline script for the HTML shell. It runs only on the live host, so the
 * development server sends no events. It loads the SDK at `DOMContentLoaded`:
 * the app bundles are `defer`, so the SDK downloads after them and doesn't
 * delay the hydration.
 *
 * PostHog starts only at the first trusted pointer, key, touch or wheel event,
 * so a link scanner that only loads the page sends nothing. `scroll` doesn't
 * count: the browser scrolls by itself when it restores a page.
 *
 * The script records the first page view in the event handler. The SDK's own
 * first page view runs on a timer, and Chrome holds timers while a finger is
 * on the screen: after a first tap on a trek card, the timer runs when the
 * home page is gone.
 */
export function analyticsScript() {
  return `if (window.location.hostname === '${new URL(SITE_URL).hostname}') {
  (function () {
    var signals = ${JSON.stringify(HUMAN_SIGNALS)}
    var human = false
    var loaded = false
    function start() {
      if (!human || !loaded) return
      window.posthog.init('${POSTHOG_TOKEN}', ${JSON.stringify(POSTHOG_CONFIG)})
      window.posthog.capture('$pageview')
      window.posthog.set_config({ capture_pageview: 'history_change' })
    }
    function onSignal(event) {
      if (!event.isTrusted) return
      signals.forEach(function (name) {
        window.removeEventListener(name, onSignal, true)
      })
      human = true
      start()
    }
    signals.forEach(function (name) {
      window.addEventListener(name, onSignal, { capture: true, passive: true })
    })
    document.addEventListener('DOMContentLoaded', function () {
      var sdk = document.createElement('script')
      sdk.src = '${SDK_URL}'
      sdk.crossOrigin = 'anonymous'
      sdk.async = true
      sdk.onload = function () {
        loaded = true
        start()
      }
      document.head.appendChild(sdk)
    })
  })()
}
`
}
