#!/usr/bin/env node
/**
 * Writes the title and a `noindex` into the not-found page of a web export.
 *
 *   node scripts/seo/not-found-head.mjs [dist]
 *
 * Run it after `npx expo export --platform web`. From Expo SDK 58, the static
 * export doesn't call the `generateMetadata` of `+not-found`, so that page has
 * no head of its own.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// The same title as in `app/+not-found.tsx`.
const HEAD =
  '<title>Page not found · Waypoint</title><meta name="robots" content="noindex"/>'

const file = join(process.argv[2] ?? 'dist', '+not-found.html')
const html = readFileSync(file, 'utf8')

if (/<title[\s>]/.test(html)) {
  console.log(`${file} has a title already`)
} else if (html.split('</head>').length !== 2) {
  console.error(`${file} must hold </head> once`)
  process.exit(1)
} else {
  writeFileSync(file, html.replace('</head>', `${HEAD}</head>`))
  console.log(`${file}: title and noindex`)
}
