import { Platform } from 'react-native'
import {
  REPORT_BASES,
  REPORT_FIELDS,
  type Report,
  type ReportRequest,
} from './reportRules'
import { readDrafts, writeDrafts } from './savedDrafts'

/**
 * The address of the Worker in `worker/`, which `wrangler deploy` prints. While
 * it is empty, the app hides the report button.
 */
const LIVE_REPORTS_URL: string =
  'https://waypoint-reports.raajnadar.workers.dev'

/** The web dev server sends to `wrangler dev`, so a test saves nothing live. */
const REPORTS_URL =
  __DEV__ && Platform.OS === 'web' ? 'http://localhost:8787' : LIVE_REPORTS_URL

export const CAN_REPORT = REPORTS_URL !== ''

const TIMEOUT_MS = 15 * 1000

/** `full`: the Worker takes no more reports today. */
export type SendResult = 'sent' | 'full' | 'failed'

export async function sendReport(request: ReportRequest): Promise<SendResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(REPORTS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: controller.signal,
    })
    if (response.ok) return 'sent'
    return response.status === 429 ? 'full' : 'failed'
  } catch {
    return 'failed'
  } finally {
    clearTimeout(timer)
  }
}

/** The form as the reader left it. */
export interface ReportDraft {
  field: Report['field'] | null
  value: string
  basis: Report['basis'] | null
}

export const EMPTY_DRAFT: ReportDraft = { field: null, value: '', basis: null }

/**
 * Each way into the form has a draft of its own, so a text about the water
 * never shows in the form that the link beside the distance opens.
 */
export interface DraftOf extends Pick<Report, 'trek' | 'route'> {
  /** The detail whose link opened the form. */
  entry?: Report['field']
}

function draftKey({ trek, route, entry }: DraftOf) {
  return [trek, route, entry].filter(Boolean).join('/')
}

function allDrafts(): Record<string, Partial<ReportDraft>> {
  try {
    const drafts: unknown = JSON.parse(readDrafts() ?? '{}')
    return typeof drafts === 'object' && drafts !== null ? { ...drafts } : {}
  } catch {
    return {}
  }
}

/** The unsent report, kept on the device. A new one has `entry` selected. */
export function loadDraft(of: DraftOf): ReportDraft {
  const draft = allDrafts()[draftKey(of)]
  return {
    field:
      REPORT_FIELDS.find((entry) => entry === draft?.field) ?? of.entry ?? null,
    value: typeof draft?.value === 'string' ? draft.value : '',
    basis: REPORT_BASES.find((entry) => entry === draft?.basis) ?? null,
  }
}

export function saveDraft(of: DraftOf, draft: ReportDraft) {
  writeDrafts(JSON.stringify({ ...allDrafts(), [draftKey(of)]: draft }))
}

export function forgetDraft(of: DraftOf) {
  const { [draftKey(of)]: _sent, ...others } = allDrafts()
  writeDrafts(JSON.stringify(others))
}
