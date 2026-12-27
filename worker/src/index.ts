import {
  REPORT_BASES,
  REPORT_FIELDS,
  REPORT_MAX_LENGTH,
  type Report,
  type ReportRequest,
} from '../../src/data/reportRules'

/** The part of the D1 API that this Worker uses. */
interface Database {
  prepare(sql: string): {
    bind(...values: string[]): {
      run(): Promise<{ meta: { changes: number } }>
    }
  }
}

interface Env {
  DB: Database
  /** The origin of the web app. */
  SITE_URL: string
}

/** Stops a flood of reports. The count starts again at 00:00 UTC. */
const MAX_REPORTS_PER_DAY = 200

/** Room for `REPORT_MAX_LENGTH` characters of Devanagari, at 3 bytes each. */
const MAX_BODY_BYTES = 4096

const ROUTES_MAX_AGE_MS = 10 * 60 * 1000

/** Control characters, and the marks that turn the direction of a text. */
const UNSAFE_CHARACTERS = /[\p{Cc}\u202A-\u202E\u2066-\u2069]+/gu

/** One statement, so two reports at the same time can't pass the limit. */
const INSERT_UNDER_LIMIT = `
  INSERT INTO reports (day, trek, route, field, value, basis)
  SELECT ?1, ?2, ?3, ?4, ?5, ?6
  WHERE (SELECT COUNT(*) FROM reports WHERE day = ?1) < ${MAX_REPORTS_PER_DAY}
`

/**
 * Saves the reports of wrong trek details. It never reads the IP address of
 * the sender, and it logs nothing.
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // A phone app sends no origin. This check only stops other websites: a
    // script can send any origin, so the limits below must hold without it.
    const origin = request.headers.get('Origin')
    if (origin !== null && !isKnownOrigin(origin, env)) return answer(403)

    const cors = corsHeaders(origin)
    if (request.method === 'OPTIONS') return answer(204, cors)
    if (request.method !== 'POST') return answer(405, cors)

    if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) {
      return answer(413, cors)
    }
    const report = readReport(await request.text())
    if (!report) return answer(400, cors)

    const routes = await knownRoutes(env)
    if (!routes.has(routeKey(report.trek, report.route))) {
      return answer(400, cors)
    }

    // The day and not the time, so a report says less about its sender.
    const day = new Date().toISOString().slice(0, 10)
    const { trek, route, field, value, basis } = report
    const { meta } = await env.DB.prepare(INSERT_UNDER_LIMIT)
      .bind(day, trek, route, field, value, basis)
      .run()
    return answer(meta.changes === 0 ? 429 : 204, cors)
  },
}

function answer(status: number, headers?: HeadersInit) {
  return new Response(null, { status, headers })
}

function isKnownOrigin(origin: string, env: Env) {
  return origin === env.SITE_URL || /^http:\/\/localhost:\d+$/.test(origin)
}

function corsHeaders(origin: string | null): HeadersInit {
  if (origin === null) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

/** The report in `body`, or `null` when a field is wrong or a bot sent it. */
function readReport(body: string): Report | null {
  let input: Partial<Record<keyof ReportRequest, unknown>> | null
  try {
    input = JSON.parse(body)
  } catch {
    return null
  }
  if (typeof input !== 'object' || input === null || input.trap !== '') {
    return null
  }

  const { trek, route } = input
  const field = REPORT_FIELDS.find((entry) => entry === input.field)
  const basis = REPORT_BASES.find((entry) => entry === input.basis)
  if (typeof trek !== 'string' || typeof route !== 'string') return null
  if (!field || !basis || typeof input.value !== 'string') return null

  const value = input.value.replace(UNSAFE_CHARACTERS, ' ').trim()
  if (value === '' || value.length > REPORT_MAX_LENGTH) return null
  return { trek, route, field, value, basis }
}

function routeKey(trek: string, route: string) {
  return `${trek}/${route}`
}

let saved: { routes: Set<string>; at: number } | undefined

/**
 * The routes in the hosted trek file. The Worker reads the live file, so a new
 * trek needs no new deploy of the Worker.
 */
async function knownRoutes(env: Env) {
  if (saved && Date.now() - saved.at < ROUTES_MAX_AGE_MS) return saved.routes

  const response = await fetch(`${env.SITE_URL}/api/v2/treks.json`)
  if (!response.ok) throw new Error(`The trek file gave ${response.status}`)
  const { treks } = (await response.json()) as {
    treks: { id: string; routes: { id: string }[] }[]
  }
  const routes = new Set(
    treks.flatMap((trek) =>
      trek.routes.map((route) => routeKey(trek.id, route.id)),
    ),
  )
  saved = { routes, at: Date.now() }
  return routes
}
