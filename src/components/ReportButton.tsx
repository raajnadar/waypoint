import { useTheme } from '@rootnative/core'
import { Button, Column, Row, Typography } from '@rootnative/material3'
import { BottomSheet } from '@rootnative/material3/bottom-sheet'
import type { MaterialTheme } from '@rootnative/material3/theme'
import { createContext, use, useMemo, useState, type ReactNode } from 'react'
import {
  AccessibilityInfo,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  type TextStyle,
} from 'react-native'
import {
  REPORT_BASES,
  REPORT_FIELDS,
  REPORT_MAX_LENGTH,
  type ReportBasis,
  type ReportField,
} from '../data/reportRules'
import {
  CAN_REPORT,
  EMPTY_DRAFT,
  forgetDraft,
  loadDraft,
  saveDraft,
  sendReport,
  type ReportDraft,
  type SendResult,
} from '../data/reports'
import {
  capitalise,
  formatHours,
  unconfirmedFields,
  WATER_LABEL,
  type Route,
  type Trek,
} from '../data/types'
import { Legend } from './FilterBar'
import { OVERLAY_HOST } from './Tip'

const TITLE = 'Report a wrong detail'

/** The title when the link beside an unconfirmed detail opened the form. */
const ENTRY_TITLE = 'Do you know this detail?'

export const FIELD_LABEL: Record<ReportField, string> = {
  water: 'Water',
  distance: 'Distance',
  time: 'Time up',
  height: 'Summit height',
  grade: 'Grade',
  transport: 'Transport',
  position: 'Map position',
  other: 'Other',
}

const BASIS_LABEL: Record<ReportBasis, string> = {
  'been-there': 'I was there',
  'read-it': 'I read it',
}

const RESULT: Record<SendResult, string> = {
  sent: 'Thank you! We check each report before we change a detail.',
  full: 'We got too many reports today. Your text stays on this device, so you can send it tomorrow.',
  failed:
    "We couldn't send the report. Your text stays on this device, so you can send it later.",
}

/**
 * A fixed height, so the field stays above the keyboard of a phone browser,
 * which doesn't report its keyboard. The place picker does the same.
 */
const SHEET_SNAP_POINTS: ['90%'] = ['90%']

/** About four lines of text. */
const VALUE_MIN_HEIGHT = 104

interface ReportProps {
  trek: Trek
  /** The route that the page shows. */
  route: Route
}

interface ReportActions {
  /** The details of this route that have no second source. */
  unconfirmed: ReadonlySet<ReportField>
  /** Opens the form, with `field` selected when a link beside it asks. */
  open: (field?: ReportField) => void
}

const ReportContext = createContext<ReportActions | null>(null)

/** `null` while the Worker has no address, so no link opens the form. */
export function useReport() {
  return use(ReportContext)
}

/** Holds the one form of a trek page, for its button and its links. */
export function ReportProvider({
  trek,
  route,
  children,
}: ReportProps & { children: ReactNode }) {
  const theme = useTheme<MaterialTheme>()
  const [visible, setVisible] = useState(false)
  const [entry, setEntry] = useState<ReportField>()
  const report = useMemo<ReportActions>(
    () => ({
      unconfirmed: unconfirmedFields(trek, route),
      open: (field) => {
        setEntry(field)
        setVisible(true)
      },
    }),
    [trek, route],
  )
  if (!CAN_REPORT) return children

  const title = entry ? ENTRY_TITLE : TITLE

  function close() {
    if (Platform.OS !== 'web') Keyboard.dismiss()
    setVisible(false)
  }

  return (
    <ReportContext value={report}>
      {children}
      <BottomSheet
        visible={visible}
        onDismiss={close}
        snapPoints={SHEET_SNAP_POINTS}
        hostName={OVERLAY_HOST}
        accessibilityLabel={title}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 24,
            paddingBottom: 24,
            gap: 20,
          }}
          // A chip and the send button take the first tap while the keyboard
          // is open.
          keyboardShouldPersistTaps="handled"
        >
          <Column gap="xs">
            <Typography variant="titleLarge" level={2}>
              {title}
            </Typography>
            <Typography
              variant="bodyMedium"
              color={theme.colors.onSurfaceVariant}
            >
              {`${trek.name} · ${route.name}`}
            </Typography>
          </Column>
          <ReportForm
            key={entry}
            trek={trek}
            route={route}
            entry={entry}
            unconfirmed={report.unconfirmed}
            onDone={close}
          />
        </ScrollView>
      </BottomSheet>
    </ReportContext>
  )
}

/** Opens the form with no detail selected. */
export function ReportButton() {
  const theme = useTheme<MaterialTheme>()
  const report = useReport()

  return (
    <Button
      variant="outlined"
      shape="square"
      leadingIcon="flag-outline"
      containerColor={theme.colors.surfaceContainerLow}
      contentColor={theme.colors.primary}
      // `containerColor` also sets the border, so state the outline back.
      style={{
        width: '100%',
        borderWidth: 1,
        borderColor: theme.colors.outline,
      }}
      onPress={() => report?.open()}
    >
      {TITLE}
    </Button>
  )
}

/** What the page says now. The sheet covers it. */
function shownValue(field: ReportField, trek: Trek, route: Route) {
  switch (field) {
    case 'water':
      return WATER_LABEL[route.water]
    case 'distance':
      return route.distanceKm === undefined
        ? undefined
        : `${route.distanceKm} km`
    case 'time':
      return formatHours(route.ascentHours)
    case 'height':
      return `${trek.elevationM} m`
    case 'grade':
      return capitalise(route.difficulty)
    default:
      return undefined
  }
}

interface ReportFormProps extends ReportProps {
  entry?: ReportField
  unconfirmed: ReadonlySet<ReportField>
  onDone: () => void
}

/** Mounts with each opening, so it starts with the text that wasn't sent. */
function ReportForm({
  trek,
  route,
  entry,
  unconfirmed,
  onDone,
}: ReportFormProps) {
  const theme = useTheme<MaterialTheme>()
  const muted = theme.colors.onSurfaceVariant
  const of = { trek: trek.id, route: route.id }
  const draftOf = { ...of, entry }
  const [draft, setDraft] = useState(() => loadDraft(draftOf))
  const [trap, setTrap] = useState('')
  const [status, setStatus] = useState<'editing' | 'sending' | SendResult>(
    'editing',
  )
  const { field, value, basis } = draft
  const shown = field ? shownValue(field, trek, route) : undefined
  const isUnconfirmed = field !== null && unconfirmed.has(field)

  function change(part: Partial<ReportDraft>) {
    const next = { ...draft, ...part }
    setDraft(next)
    setStatus('editing')
    saveDraft(draftOf, next)
  }

  async function send() {
    if (!field || !basis) return
    setStatus('sending')
    const result = await sendReport({ ...of, field, value, basis, trap })
    if (result === 'sent') {
      forgetDraft(draftOf)
      setDraft(EMPTY_DRAFT)
    }
    setStatus(result)
    AccessibilityInfo.announceForAccessibility(RESULT[result])
  }

  if (status === 'sent') {
    return (
      <Column gap="lg">
        <Typography variant="bodyLarge">{RESULT.sent}</Typography>
        <Button
          variant="filled"
          shape="square"
          style={{ width: '100%' }}
          onPress={onDone}
        >
          Close
        </Button>
      </Column>
    )
  }

  return (
    <>
      <Column gap="sm">
        <Legend
          label="Which detail?"
          values={REPORT_FIELDS}
          selected={field}
          onToggle={(next) => change({ field: next })}
          display={(entry) => FIELD_LABEL[entry]}
          describe={(entry) => `Detail: ${FIELD_LABEL[entry]}`}
        />
        {shown ? (
          <Row gap="sm" align="center">
            <Typography
              variant="bodySmall"
              color={muted}
              style={{ flexShrink: 1 }}
            >
              {`Waypoint shows: ${shown}`}
            </Typography>
            {isUnconfirmed && value.trim() === '' ? (
              <Button
                variant="text"
                onPress={() => change({ value: `It's right: ${shown}` })}
              >
                It's right
              </Button>
            ) : null}
          </Row>
        ) : null}
      </Column>

      <Column gap="sm">
        <Typography variant="titleSmall" level={3} color={muted}>
          What's the right detail?
        </Typography>
        <ValueField
          value={value}
          onChange={(next) => change({ value: next })}
        />
        <Typography variant="bodySmall" color={muted}>
          If you read it, say where.
        </Typography>
      </Column>

      <Legend
        label="How do you know?"
        values={REPORT_BASES}
        selected={basis}
        onToggle={(next) => change({ basis: next })}
        display={(entry) => BASIS_LABEL[entry]}
        describe={(entry) => BASIS_LABEL[entry]}
      />

      {Platform.OS === 'web' ? (
        <TrapField value={trap} onChange={setTrap} />
      ) : null}

      <Column gap="sm">
        <Typography variant="bodySmall" color={muted}>
          We save only this form, the trek, the route and the date. We don't
          save who you are, so please don't type your name or phone number.
        </Typography>
        {status === 'full' || status === 'failed' ? (
          <Typography variant="bodyMedium" color={theme.colors.error}>
            {RESULT[status]}
          </Typography>
        ) : null}
        <Button
          variant="filled"
          shape="square"
          style={{ width: '100%' }}
          loading={status === 'sending'}
          disabled={!field || !basis || value.trim() === ''}
          onPress={send}
        >
          Send
        </Button>
      </Column>
    </>
  )
}

function ValueField({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const theme = useTheme<MaterialTheme>()
  const [focused, setFocused] = useState(false)

  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      accessibilityLabel="The right detail"
      multiline
      maxLength={REPORT_MAX_LENGTH}
      style={[
        {
          minHeight: VALUE_MIN_HEIGHT,
          padding: 12,
          borderRadius: theme.shape.cornerMedium,
          borderWidth: 1,
          borderColor: focused ? theme.colors.primary : theme.colors.outline,
          backgroundColor: theme.colors.surfaceContainerLow,
          fontFamily: theme.typography.bodyMedium.fontFamily,
          // 16: a smaller size makes Safari on iOS zoom the page on focus.
          fontSize: 16,
          color: theme.colors.onSurface,
          textAlignVertical: 'top',
        },
        // The border shows the focus, so the input needs no ring of its own.
        Platform.OS === 'web'
          ? ({ outlineStyle: 'none', resize: 'none' } as unknown as TextStyle)
          : null,
      ]}
    />
  )
}

/**
 * A field that a person can't see or reach. A bot that fills in each field
 * fills in this one, and the Worker refuses the report.
 */
function TrapField({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  return (
    <input
      name="link"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      autoComplete="off"
      tabIndex={-1}
      aria-hidden
      style={{
        position: 'absolute',
        width: 1,
        height: 1,
        opacity: 0,
        pointerEvents: 'none',
      }}
    />
  )
}
