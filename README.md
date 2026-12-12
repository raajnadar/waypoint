# RootNative UI Example

A Maharashtra trek discovery app built with [RootNative UI](https://github.com/rootnative/ui) and [Expo Router](https://docs.expo.dev/router/introduction/).

The app uses a "Survey" theme: the paper and sepia ink colours of a topographic map sheet, on a plain field guide layout. Each trek shows its facts with icons, a coloured difficulty pill and tags for what you meet on the trail. RootNative UI ships Material Design 3 as its default skin, and this example changes that look with theme tokens only.

## Live demo

**https://waypoint.raajnadar.in/**

Scan to open the demo on a phone:

<img src="assets/qr-web.svg" alt="QR code that links to https://waypoint.raajnadar.in/" width="180" height="180">

This QR code opens the **web build** in the phone browser. It does not open Expo Go. To run the app in Expo Go, start the dev server as shown below — `expo start` prints its own QR code in the terminal.

## Run it locally

The package manager is **yarn** (`yarn.lock`).

```bash
yarn install
npx expo start
```

Then press `i` for iOS, `a` for Android, or `w` for web. To open the app on a phone, install [Expo Go](https://expo.dev/go) and scan the QR code that `expo start` prints.

## What's included

- Expo SDK 58 with Expo Router
- `@rootnative/core` — theme system with Material Design 3 tokens
- `@rootnative/components` — UI components (Button, Card, Typography, and more)
- `@rootnative/inertia` — the animation layer
- `@rootnative/impulse` — gesture hooks: pinch, pan and double tap zoom the map
- `ThemeProvider` already wired up in the root layout
- A custom "Survey" theme, light and dark: Spectral for the trek names, IBM
  Plex Sans for all other text, round corners and soft shadows
- A plain map of the treks, with one dot for each trek in the colour of its
  difficulty
- A Simple or Full detail level in the settings menu. Full adds figures: the
  summit height on a plate, and the gradient and the sunrise on the detail page
- A tooltip on each icon button: hover on the web, long press on a phone
- Offline use: a service worker and an install manifest on the web, and a
  saved copy on disk on iOS and Android
- A five-day forecast for each summit from [Open-Meteo](https://open-meteo.com/),
  which needs no key, with a warning for heavy rain and thunderstorms
- How to get there: the train, bus and jeep to each base village
- Sort by distance: the location button beside the find field asks for your
  location, then orders the treks by the straight-line distance to each base
  village. The app keeps the
  position in memory for the session, and doesn't save it or send it anywhere

## Data

The trek records are one JSON file in this repo, served by the same GitHub
Pages deployment as the web app:

```
public/api/v2/treks.json
https://waypoint.raajnadar.in/api/v2/treks.json
```

Expo copies `public/` into the web export as is, so a push that edits the
file publishes it with the site. The app fetches the hosted file on start.
`src/data/useTreks.ts` also imports the same file at build time, so the list
renders at once and the app has a fallback when the fetch fails. There is one
copy. Photos and extracts aren't in the file. The app fetches them from
Wikipedia with each trek's `wikiTitle`.

`public/api/v1/treks.json` is the old shape, with one route for each trek.
Builds from before v2 read it, so don't edit or delete it.

GitHub Pages sends `cache-control: max-age=600`, so an edit can take 10
minutes to reach a device.

### The trek record

| Field        | Type                                       | Meaning                                                 |
| ------------ | ------------------------------------------ | ------------------------------------------------------- |
| `id`         | string, lower case, `a-z 0-9 -`            | Stable key. The app routes to `/trek/<id>`.             |
| `name`       | string                                     | Display name.                                           |
| `nameMr`     | string                                     | The name in Marathi, in Devanagari.                     |
| `subtitle`   | string                                     | One line under the name.                                |
| `wikiTitle`  | string                                     | Wikipedia page title. The app fetches the photo with it. |
| `district`   | string                                     | District of Maharashtra.                                |
| `elevationM` | number                                     | Summit elevation, metres.                               |
| `lat`, `lon` | number                                     | Summit position. The app gets the sheet number from it. |
| `season`     | array of `monsoon` \| `winter` \| `summer` | Best seasons. At least one. The app filters on it.      |
| `features`   | array of string                            | Tags. The plate and the detail screen show the trail tags. |
| `note`       | string                                     | One or two sentences for the detail screen.             |
| `routes`     | array of routes, at least one              | Ways up. The usual route comes first.                   |
| `sources`    | array of URLs                              | Where the route data comes from.                        |
| `verify`     | array of field names, optional             | Trek fields that need a second source.                  |

### The route record

| Field              | Type                           | Meaning                                                         |
| ------------------ | ------------------------------ | --------------------------------------------------------------- |
| `id`               | string, lower case             | Unique in its trek. The detail URL carries it as `?route=`.     |
| `name`             | string                         | Route name, such as `Pachnai` or `Chor Darwaja (Gunjavane)`.    |
| `baseVillage`      | string                         | Where the ascent starts.                                        |
| `baseLat`, `baseLon` | number                       | Position of the base village.                                   |
| `baseElevationM`   | number                         | Base height, metres, from the terrain model. Below `elevationM`. |
| `distanceKm`       | number, optional               | One way. Leave it out when no source gives it.                  |
| `ascentHours`      | `[min, max]`                   | Time up, hours, as the sources give it.                         |
| `difficulty`       | `easy` \| `moderate` \| `hard` | Grade. The grade filter matches any route.                      |
| `water`            | `all-year` \| `seasonal` \| `none` | Drinking water after the base village.                      |
| `note`             | string, optional               | A fact a hiker needs: ladders, a permit, a closure.             |
| `transit`          | object, optional               | How to reach the base village by train, bus or jeep. See below. |
| `verify`           | array of field names, optional | Route fields with one source, sources that disagree, or none.   |

`transit.legs` is the trip in order. Each leg has `modes` (`train`, `bus`,
`jeep`, `auto`, `taxi` or `walk`, the usual one first) and `to`. It can also
have `from`, `hours` as `[min, max]`, and a `note`. A train leg has no `from`,
because a line has many stations to board at. `transit.note` gives another way
in, a warning, or the part of the trip that no source covers. The detail page
shows it in the "Getting to" block. The facts come from trek sites, and most
have one source or sources that disagree, so most routes list `transit` in
`verify`.

The daylight plan on the detail page reads the `max` of `ascentHours`. It adds
a descent of 60% of that, rounded up to half an hour, and 1 hour to spare.
"Start by" is sunset minus that sum, rounded down to 15 minutes. Sunrise and
sunset are for the summit position, today in India. The app calculates them in
`src/data/daylight.ts`, with no network.

The grades follow one rule:

- `easy`: a clear path or steps, under about 2 hours up, nothing exposed.
- `moderate`: about 2 to 4 hours, or short rock where hands help.
- `hard`: over about 4 hours, exposed rock-cut steps, ladders on exposed rock, or a guide or rope for most hikers.

The seasons follow the months in India:

- `monsoon`: June to September.
- `winter`: October to February.
- `summer`: March to May.

A plate shows a season mark for the month now. Only the smaller group of
treks gets a mark. When most treks are in season, the treks out of season
show "Off season". Else, the treks in season show "In season".

The plate and the detail page show `features` as trail tags, the hardest
first: rock patch, ladders, cliff, and so on. `summit` and `fort` aren't tags.
The list of tags and their order is `TRAIL_FEATURES` in `src/data/types.ts`. A
feature that isn't in that list doesn't show.

The TypeScript types are `Trek` and `Route` in `src/data/types.ts`. A field
added to the JSON must be added there too.

### Edit a record

1. Edit `public/api/v2/treks.json`.
2. Keep the field names and types in the tables. Nothing checks them.
3. Remove a field from `verify` only when a second source confirms the value.
4. Push to `main`. The deploy publishes the file with the site, and the app
   reads the new data on the next start. A native build needs no new release.

## Offline

The app works with no network after one visit on the web, or one launch on a
phone. When the treks come from a saved copy, the gallery shows
`Offline · saved 2 Dec` with the date of that copy.

### On iOS and Android

The app saves the last data from the network in its document folder: the trek
file, the Wikipedia extracts, and each photo as a file. The next launch shows
this copy at once, then asks the network. The app doesn't download a photo
again when its Wikimedia URL didn't change. The code is in
`src/data/savedSheet.native.ts`.

### On the web

`public/sw.js` is a service worker. `public/manifest.webmanifest` lets a
browser install the site.

- On install, the worker keeps each page, bundle, font and icon of the deploy.
- After the page loads the data, the worker keeps the trek file, the Wikipedia
  answers and the photos.
- Pages and data try the network first. After 4 s with no answer, the saved
  copy shows.
- Photos come from the saved copy first, because a Wikimedia photo URL never
  changes its content.

The worker needs the list of files in the export. `scripts/pwa/precache.mjs`
writes it into `dist/sw.js`, and the deploy runs it after `expo export`.
Without that step, the worker keeps only the data.

Only the export registers the worker, not `expo start`. To try it on your
computer:

1. Run `npx expo export --platform web`.
2. Run `node scripts/pwa/precache.mjs dist`.
3. Serve `dist/` at the root path `/`, as GitHub Pages does.

The PNG icons in `public/icons/` come from `icon.svg`. When you change it,
render it again at 512, 192 and 180 px.

## Project structure

```
app/
├── _layout.tsx       # Root layout with ThemeProvider
├── index.tsx         # Trek list screen
├── map.tsx           # Map screen, for a phone
└── trek/[id].tsx     # Trek detail screen
src/
├── components/       # TrekCard, FilterBar, SheetIndex (the map), Stat, Tip
├── data/             # Trek types, the data fetch, the Wikipedia fetch, the saved copy
├── offline/          # The page side of the service worker
└── theme/            # Survey theme, fonts, colour mode
assets/               # App icons, splash screen, demo QR code
public/api/v2/        # treks.json, served with the web export (v1 for old builds)
public/sw.js          # The service worker, for offline use on the web
public/manifest.webmanifest  # Lets a browser install the site
public/icons/         # The install icons, from icon.svg
scripts/pwa/          # precache.mjs writes the list of app files into the worker
app.json              # Expo config
package.json
tsconfig.json
CLAUDE.md             # Points AI agents at the RootNative LLM docs
```

## Deployment

[.github/workflows/deploy-web.yml](.github/workflows/deploy-web.yml) deploys the web build to GitHub Pages. It runs on a push to `main` and on manual dispatch.

The workflow runs `yarn install --frozen-lockfile`, then `npx expo export --platform web`, then `node scripts/pwa/precache.mjs dist` (see [Offline](#offline)), then copies `dist/+not-found.html` to `dist/404.html`, because GitHub Pages serves `404.html` for an unknown path. It uploads `dist/` as the Pages artifact.

Two points about [app.json](app.json) make this work:

- `web.output` is `static`, so the export writes pre-rendered HTML files.
- There is no `experiments.baseUrl`, because Pages serves this site from the
  root of the custom domain `waypoint.raajnadar.in`. If the site moves to a
  subpath, such as `<user>.github.io/<repo>/`, set `experiments.baseUrl` to
  that subpath. Every bundled asset then gets that prefix.

To turn the deployment on, set **Settings → Pages → Source** to **GitHub Actions** in the repository.

The custom domain is set in **Settings → Pages → Custom domain**, not in a
`CNAME` file. GitHub ignores a `CNAME` file when an Actions workflow deploys
the site. The DNS record is a `CNAME` from `waypoint.raajnadar.in` to
`raajnadar.github.io`.

`dist/` is in `.gitignore`. Never commit a build.

## Learn more

- [Quick Start Guide](https://rootnative.github.io/ui/quick-start)
- [RootNative Docs](https://rootnative.github.io/ui)
- [Component API Reference](https://rootnative.github.io/ui/llms-full.txt)
- [GitHub](https://github.com/rootnative/ui)
