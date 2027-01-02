<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/waypoint-logo-on-dark.svg">
    <img src=".github/assets/waypoint-logo.svg" alt="Waypoint, Sahyadri treks" width="420">
  </picture>
</h1>

<p align="center">
  Find a trek in the Sahyadri range of Maharashtra, and plan the day.<br>
  <a href="https://waypoint.raajnadar.in/"><b>waypoint.raajnadar.in</b></a>
</p>

Waypoint shows the treks of the Sahyadri with their routes, the time up, the
grade, the weather and the way to the base village. It runs on iOS, Android
and the web, and it works offline after the first visit.

Waypoint is also an example app for [RootNative UI](https://github.com/rootnative/ui).
RootNative UI ships Material Design 3 as its default look. Waypoint changes
that look with theme tokens only.

## Open it

Open **https://waypoint.raajnadar.in/** in a browser on a phone or a computer.
You can install it from the browser as an app.

## Features

- Find a trek by name, district or village. Filter the treks by grade and
  season.
- Show only the treks near a railway station: within 10 km, or a limit that
  you type. The distance is a straight line from the station to the base
  village.
- Sort the treks by height, climb, time up or distance from you.
- Directions to a trek. The location button in the top bar uses your
  location, or a place that you type, such as your town or your station.
  Then each card shows how far its base village is, and the trek page opens
  a route to the village in your maps app. The app keeps your location in
  memory for the session, and doesn't save it or send it anywhere. The
  place search uses [Photon](https://photon.komoot.io) with OpenStreetMap
  data: only the words you type go to it, and the place you choose stays on
  your device.
- A map with one dot for each trek, in the colour of its grade. Pinch, pan
  and double tap zoom the map. On a phone, the Map button at the bottom of
  the screen opens it.
- A five-day forecast for each summit from [Open-Meteo](https://open-meteo.com/),
  with a warning for heavy rain and thunderstorms. Open-Meteo needs no key.
- A daylight plan: the latest time to start, from the sunset and the time up
  and down.
- How to get there: the train, bus and jeep to each base village.
- A Simple or Full detail level in the settings menu. Full adds figures: the
  summit height on a card, and the gradient and the sunrise on the trek page.
- Light and dark themes, or the theme of your device, in the settings menu.
- Offline use: the web app installs from the browser, and the phone app keeps
  a saved copy on disk.
- A form to report a wrong detail, on each trek page. It needs no account. See
  [Reports of wrong details](#reports-of-wrong-details).
- A tooltip on each icon button: hover on the web, long press on a phone.

## Built with

- Expo SDK 58 and Expo Router
- `@rootnative/core`: the theme engine
- `@rootnative/material3`: the UI components, such as `AppBar`, `Card` and
  `Typography`, and the Material Design 3 themes
- `@rootnative/inertia`: the animation layer
- `@rootnative/impulse`: the gestures that zoom the map

The "Survey" theme in `src/theme/survey.ts` gives the app the paper and ink
colours of a topographic map sheet. It uses Spectral for the trek names, IBM
Plex Sans for all other text, round corners and soft shadows.

## Run it locally

You need Node 24 (see `.nvmrc`) and yarn.

```bash
yarn install
npx expo start
```

Then press `i` for iOS, `a` for Android, or `w` for web. To open the app on a
phone, install [Expo Go](https://expo.dev/go) and scan the QR code that
`expo start` prints.

## Data

The trek records are one JSON file in this repo. The same GitHub Pages
deployment serves it with the web app:

```
public/api/v2/treks.json
https://waypoint.raajnadar.in/api/v2/treks.json
```

Expo copies `public/` into the web export as it is, so a push that edits the
file publishes it with the site. The app fetches the hosted file on start.
`src/data/useTreks.ts` also imports the same file at build time. So the list
shows at once, and the app has a fallback when the fetch fails. There is one
copy.

Photos and extracts aren't in the file. The app fetches them from Wikipedia
with the `wikiTitle` of each trek.

`public/api/v1/treks.json` is the old shape, with one route for each trek.
Builds from before v2 read it, so don't edit or delete it.

GitHub Pages sends `cache-control: max-age=600`, so an edit can take 10
minutes to reach a device.

### The trek record

| Field        | Type                                       | Meaning                                                  |
| ------------ | ------------------------------------------ | -------------------------------------------------------- |
| `id`         | string, lower case, `a-z 0-9 -`            | Stable key. The app routes to `/trek/<id>`.              |
| `name`       | string                                     | Display name.                                            |
| `nameMr`     | string                                     | The name in Marathi, in Devanagari.                      |
| `subtitle`   | string                                     | One line under the name.                                 |
| `wikiTitle`  | string                                     | Wikipedia page title. The app fetches the photo with it. |
| `district`   | string                                     | District of Maharashtra.                                 |
| `elevationM` | number                                     | Summit elevation, metres.                                |
| `lat`, `lon` | number                                     | Summit position. The app gets the sheet number from it.  |
| `season`     | array of `monsoon` \| `winter` \| `summer` | Best seasons. At least one. The app filters on it.       |
| `features`   | array of string                            | Tags. The card and the trek page show the trail tags.    |
| `note`       | string                                     | One or two sentences for the trek page.                  |
| `routes`     | array of routes, at least one              | Ways up. The usual route comes first.                    |
| `sources`    | array of URLs                              | Where the route data comes from.                         |
| `verify`     | array of field names, optional             | Trek fields that need a second source.                   |

### The route record

| Field                | Type                               | Meaning                                                          |
| -------------------- | ---------------------------------- | ---------------------------------------------------------------- |
| `id`                 | string, lower case                 | Unique in its trek. The trek page URL carries it as `?route=`.   |
| `name`               | string                             | Route name, such as `Pachnai` or `Chor Darwaja (Gunjavane)`.     |
| `baseVillage`        | string                             | Where the ascent starts.                                         |
| `baseLat`, `baseLon` | number                             | Position of the base village.                                    |
| `baseElevationM`     | number                             | Base height, metres, from the terrain model. Below `elevationM`. |
| `station`            | object, optional                   | Railway station for this route: `name`, `lat`, `lon`. See below. |
| `distanceKm`         | number, optional                   | One way. Leave it out when no source gives it.                   |
| `ascentHours`        | `[min, max]`                       | Time up, hours, as the sources give it.                          |
| `difficulty`         | `easy` \| `moderate` \| `hard`     | Grade. The grade filter matches any route.                       |
| `water`              | `all-year` \| `seasonal` \| `none` | Drinking water after the base village.                           |
| `note`               | string, optional                   | A fact a hiker needs: ladders, a permit, a closure.              |
| `transit`            | object, optional                   | How to reach the base village by train, bus or jeep. See below.  |
| `verify`             | array of field names, optional     | Route fields with one source, sources that disagree, or none.    |

`station` is where you leave the train, not always the nearest station on the
map. It's the `to` of the last train leg in `transit`. A trip that starts with a
bus gets the main station of that city: Pune, or Nashik Road for Nashik. The
positions are from
[OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

`transit.legs` is the trip in order. Each leg has `modes` and `to`:

- `modes` is `train`, `bus`, `jeep`, `auto`, `taxi` or `walk`, with the usual
  one first.
- A leg can also have `from`, `hours` as `[min, max]`, and a `note`.
- A train leg has no `from`, because a line has many stations to board at.

`transit.note` gives another way in, a warning, or the part of the trip that no
source covers. The trek page shows it in the "Getting to" block. The facts come
from trek sites, and most have one source or sources that disagree. So most
routes list `transit` in `verify`.

The daylight plan on the trek page reads the `max` of `ascentHours`:

1. It adds a descent of 60% of that time, rounded up to half an hour.
2. It adds 1 hour to spare.
3. "Start by" is the sunset minus that sum, rounded down to 15 minutes.

The sunrise and the sunset are for the summit position, today in India.
`src/data/daylight.ts` calculates them with no network.

The grades follow one rule:

- `easy`: a clear path or steps, under about 2 hours up, nothing exposed.
- `moderate`: about 2 to 4 hours, or short rock where hands help.
- `hard`: over about 4 hours, exposed rock-cut steps, ladders on exposed rock,
  or a guide or rope for most hikers.

The seasons follow the months in India:

- `monsoon`: June to September.
- `winter`: October to February.
- `summer`: March to May.

A card shows a season mark for the current month. Only the smaller group of
treks gets a mark. When most treks are in season, the treks out of season show
"Off season". If not, the treks in season show "In season".

The card and the trek page show `features` as trail tags, the hardest first:
rock patch, ladders, cliff, and so on. `summit` and `fort` aren't tags. The
list of tags and their order is `TRAIL_FEATURES` in `src/data/types.ts`. A
feature that isn't in that list doesn't show.

The TypeScript types are `Trek` and `Route` in `src/data/types.ts`. When you
add a field to the JSON, add it there too.

### Edit a record

1. Edit `public/api/v2/treks.json`.
2. Keep the field names and types in the tables. Nothing checks them.
3. Remove a field from `verify` only when a second source confirms the value.
   The "Not confirmed" link beside that fact then goes away.
4. Push to `main`. The deploy publishes the file with the site, and the app
   reads the new data on the next start. A native build needs no new release.

## Reports of wrong details

The "Report a wrong detail" button on a trek page opens a short form. The
reader picks the detail, types the right one, and says how they know it.

- A "Not confirmed" link shows beside each fact that `verify` lists, except the
  Marathi name. It opens the form with that detail selected. The "It's right"
  button there fills in the value that the page shows. When no source gives the
  distance, the link says "Do you know it?".
- The report goes to a small Cloudflare Worker, which saves it in a private
  database. The code and the setup are in [`worker/`](worker/README.md).
- The database holds the trek, the route, the text of the form and the date. It
  doesn't hold a name, a location or an IP address. Cloudflare handles the
  connection, so it sees the IP address, as each web host does.
- A report never changes the trek data. Check it with a second source, then
  [edit the record](#edit-a-record).
- With no network, the text stays on the device until the reader sends it.

The button and the links show only when `LIVE_REPORTS_URL` in `src/data/reports.ts` has the
address of the Worker.

## Offline

The app works with no network after one visit on the web, or one launch on a
phone. When the treks come from a saved copy, the Home screen shows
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

## Logo and icons

The icons are renders of the Waypoint logo SVGs. When the logo changes, render
each one again at the same size.

| File                                                     | Size (px)       | Use                                                        |
| -------------------------------------------------------- | --------------- | ---------------------------------------------------------- |
| `assets/icon.png`                                        | 1024            | The app icon. Square corners, because iOS rounds them.     |
| `assets/adaptive-icon.png`                               | 1024            | The Android icon, on the terracotta `#B4532A` background.  |
| `assets/adaptive-icon-monochrome.png`                    | 1024            | The Android themed icon.                                   |
| `assets/splash.png`, `assets/splash-dark.png`            | 960 × 832       | The splash screen, light and dark.                         |
| `public/favicon.ico`, `public/favicon.svg`               | 16, 32, 48; SVG | The browser tab icon. The SVG changes colour in dark mode. |
| `public/icons/icon-192.png`, `public/icons/icon-512.png` | 192, 512        | The icon of the installed web app.                         |
| `public/icons/icon-maskable-512.png`                     | 512             | The icon of the installed web app on Android.              |
| `public/icons/apple-touch-icon.png`                      | 180             | The home screen icon on an iPhone. Square corners.         |
| `public/og-image.png`                                    | 1200 × 630      | The link preview of a page without a photo.                |
| `.github/assets/waypoint-logo*.svg`                      | —               | The logo in this README.                                   |

The Android and maskable icons keep the mark in the safe circle, so no mask
cuts it. Android 12 and later cut the splash image to a circle. So keep
`imageWidth` of the splash in `app.json` at 140 or less.

The Home header draws the mark in `src/components/LogoMark.tsx`.

## Project structure

```
app/
├── +html.tsx           # The web page shell: icons, the worker, search data
├── +not-found.tsx      # The page of an unknown address
├── _layout.tsx         # Root layout with ThemeProvider
├── index.tsx           # Home: the trek list
├── map.tsx             # The map, for a phone
└── trek/[id].tsx       # The trek page
src/
├── components/         # TrekCard, FilterBar, SheetIndex (the map), LogoMark, Stat, Tip
├── data/               # Trek types, the data fetch, the Wikipedia fetch, the saved copy
├── offline/            # The page side of the service worker
└── theme/              # Survey theme, fonts, colour mode
assets/                 # App icons, splash screens
public/
├── api/v2/             # treks.json, served with the web export (v1 for old builds)
├── icons/              # The install icons
├── favicon.ico, .svg   # The browser tab icon
├── og-image.png        # The link preview of a page without a photo
├── manifest.webmanifest  # Lets a browser install the site
└── sw.js               # The service worker, for offline use on the web
scripts/pwa/            # precache.mjs writes the list of app files into the worker
scripts/seo/            # not-found-head.mjs writes the head of the 404 page
worker/                 # The Cloudflare Worker that saves the reports
.github/
├── assets/             # The logo in this README
└── workflows/          # deploy-web.yml publishes the web build
app.json                # Expo config
CLAUDE.md               # Points AI agents at the RootNative LLM docs
```

## Deployment

[`.github/workflows/deploy-web.yml`](.github/workflows/deploy-web.yml)
publishes the web build to GitHub Pages on each push to `main`. You can also
start it by hand. It runs these steps:

1. `yarn install --frozen-lockfile`
2. `npx expo export --platform web`
3. `node scripts/seo/not-found-head.mjs dist` writes the title of the 404 page
   and a `noindex`. The export gives that page no head.
4. `npx --no-install rootnative-seo dist` writes `sitemap.xml` and
   `robots.txt`. Each page with a canonical link goes in the sitemap, so a new
   trek needs no extra step.
5. `node scripts/pwa/precache.mjs dist` (see [Offline](#offline))
6. Copy `dist/+not-found.html` to `dist/404.html`, because GitHub Pages serves
   `404.html` for an unknown path.
7. `npx --no-install rootnative-seo audit dist` checks each page. The deploy
   stops when a page has no title, `<h1>` or `<main>`, or when the sitemap and
   the pages disagree.
8. Upload `dist/` as the Pages artifact.

Two settings in [app.json](app.json) make this work:

- `web.output` is `static`, so the export writes pre-rendered HTML files.
- There is no `experiments.baseUrl`, because Pages serves this site from the
  root of the custom domain `waypoint.raajnadar.in`. If the site moves to a
  subpath, such as `<user>.github.io/<repo>/`, set `experiments.baseUrl` to
  that subpath. Every bundled asset then gets that prefix.

To turn on the deployment, set **Settings → Pages → Source** to
**GitHub Actions** in the repository.

The custom domain is in **Settings → Pages → Custom domain**, not in a `CNAME`
file. GitHub ignores a `CNAME` file when an Actions workflow deploys the site.
The DNS record is a `CNAME` from `waypoint.raajnadar.in` to
`raajnadar.github.io`.

`dist/` is in `.gitignore`. Never commit a build.

## Learn more

- [RootNative UI quick start](https://rootnative.github.io/ui/quick-start)
- [RootNative UI docs](https://rootnative.github.io/ui)
- [Component API reference](https://rootnative.github.io/ui/llms-full.txt)
- [RootNative UI on GitHub](https://github.com/rootnative/ui)
