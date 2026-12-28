#!/usr/bin/env node
/**
 * Writes the list of app files into the service worker of a web export.
 *
 *   node scripts/pwa/precache.mjs [dist]
 *
 * Run it after `npx expo export --platform web`. On install, the worker then
 * keeps each page, bundle, font and icon, so the site opens with no network.
 * The version is a hash of the files, so a deploy that changes a file
 * installs a new worker, and a deploy that changes nothing doesn't.
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const dist = process.argv[2] ?? 'dist'
const baseUrl = (
  JSON.parse(readFileSync('app.json', 'utf8')).expo.experiments?.baseUrl ?? ''
).replace(/\/$/, '')

/** Files that a visitor never needs offline. */
const SKIP = [
  /^sw\.js$/,
  /^404\.html$/,
  /^\+not-found\.html$/,
  // Only a crawler reads them.
  /^sitemap\.xml$/,
  /^robots\.txt$/,
  // Only a link preview reads it.
  /^og-image\.png$/,
  // The template of a dynamic route. Each trek has its own page.
  /\[[^\]]+\]\.html$/,
  // Only builds from before v2 read it.
  /^api\/v1\//,
  /(^|\/)\./,
]

const TOKEN = "const BUILD = { version: 'dev', files: [] }"

function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    return entry.isDirectory() ? listFiles(path) : [path]
  })
}

/** The URL GitHub Pages serves the file at: `trek/kalsubai.html` is `/trek/kalsubai`. */
function urlOf(path) {
  if (path === 'index.html') return `${baseUrl}/`
  if (path.endsWith('/index.html')) return `${baseUrl}/${path.slice(0, -10)}`
  if (path.endsWith('.html')) return `${baseUrl}/${path.slice(0, -5)}`
  return `${baseUrl}/${path}`
}

const files = listFiles(dist)
  .map((file) => relative(dist, file).split(sep).join('/'))
  .filter((path) => !SKIP.some((pattern) => pattern.test(path)))
  .sort()

const hash = createHash('sha256')
let bytes = 0
for (const path of files) {
  const content = readFileSync(join(dist, path))
  bytes += content.length
  hash.update(path).update('\0').update(content)
}
const version = hash.digest('hex').slice(0, 12)

const workerPath = join(dist, 'sw.js')
const worker = readFileSync(workerPath, 'utf8')
if (worker.split(TOKEN).length !== 2) {
  console.error(`${workerPath} must hold this line once: ${TOKEN}`)
  process.exit(1)
}
const build = JSON.stringify({ version, files: files.map(urlOf) })
// A function, so a `$` in a file name isn't read as a replacement pattern.
writeFileSync(
  workerPath,
  worker.replace(TOKEN, () => `const BUILD = ${build}`),
)

console.log(
  `Precache: ${files.length} files, ${(bytes / 1024 / 1024).toFixed(1)} MB, version ${version}`,
)
