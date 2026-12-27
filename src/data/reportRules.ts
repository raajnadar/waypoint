/**
 * What a report of a wrong detail holds. The app and the Worker in `worker/`
 * both read this file, so it must not import React Native.
 */

export const REPORT_FIELDS = [
  'water',
  'distance',
  'time',
  'height',
  'grade',
  'transport',
  'position',
  'other',
] as const
export type ReportField = (typeof REPORT_FIELDS)[number]

/** How the reader knows the right detail. */
export const REPORT_BASES = ['been-there', 'read-it'] as const
export type ReportBasis = (typeof REPORT_BASES)[number]

/** The longest `value`, in characters. */
export const REPORT_MAX_LENGTH = 500

export interface Report {
  trek: string
  route: string
  field: ReportField
  /** The right detail, in the words of the reader. */
  value: string
  basis: ReportBasis
}

/** The JSON that the app sends. */
export interface ReportRequest extends Report {
  /** The text of a field that only a bot sees. Empty from a person. */
  trap: string
}
