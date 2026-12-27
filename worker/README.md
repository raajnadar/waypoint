# The report Worker

This Cloudflare Worker saves the reports of wrong trek details in a D1
database. The app sends them from the form on each trek page.

It saves the date, the trek, the route, and what the reader filled in. It never
reads the IP address, and its logs are off.

## What it refuses

- A trek, a route or a detail that isn't in the hosted trek file or in
  `src/data/reportRules.ts`.
- An empty text, or a text of more than 500 characters.
- A report from another website.
- A report with text in the hidden field, which only a bot fills in.
- More than 200 reports in one day. The count starts again at 00:00 UTC.

## Deploy it

You need a free Cloudflare account. Run each command in this folder.

1. Sign in: `npx wrangler@4 login`
2. Make the database: `npx wrangler@4 d1 create waypoint-reports`
3. Copy the ID that it prints into `database_id` in `wrangler.jsonc`.
4. Make the table:
   `npx wrangler@4 d1 migrations apply waypoint-reports --remote`
5. Deploy: `npx wrangler@4 deploy`
6. Copy the address that it prints into `LIVE_REPORTS_URL` in
   `src/data/reports.ts`, with no `/` at the end.

Deploy again only when you change this folder or `src/data/reportRules.ts`. A
new trek needs no deploy, because the Worker reads the hosted trek file.

## Read the reports

```bash
npx wrangler@4 d1 execute waypoint-reports --remote \
  --command "SELECT * FROM reports ORDER BY trek, route, field"
```

`been-there` means that the reader was at the place. `read-it` means that they
read it. Anyone can send a report, so check each one with a second source.

After you handle a report, delete it by its `id`:

```bash
npx wrangler@4 d1 execute waypoint-reports --remote \
  --command "DELETE FROM reports WHERE id = 12"
```

## Try it on your computer

1. Make the local table:
   `npx wrangler@4 d1 migrations apply waypoint-reports --local`
2. Start the Worker: `npx wrangler@4 dev`
3. Start the app in the root folder: `npx expo start --web`

In development, the web app sends each report to `localhost:8787`. So a test
never reaches the live database.
