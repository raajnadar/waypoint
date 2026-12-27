import { Typography } from '@rootnative/components'
import { useTheme } from '@rootnative/core'
import { Pressable, type ViewStyle } from 'react-native'
import type { ReportField } from '../data/reportRules'
import { FIELD_LABEL, useReport } from './ReportButton'

interface NotConfirmedProps {
  field: ReportField
  /** The link text. A fact in a half-width cell has room for two words. */
  children?: string
}

/**
 * The margins put the padding of the link in the gap around it. Without them,
 * the fact panel of a wide window gets taller than a 700pt window, and the
 * sticky panel then hides its last rows.
 */
const LINK: ViewStyle = {
  alignSelf: 'flex-start',
  paddingVertical: 4,
  marginTop: -4,
  marginBottom: -8,
}

/**
 * A link beside a fact that has no second source. It opens the report form
 * with this detail selected. It shows nothing beside a confirmed fact.
 */
export function NotConfirmed({
  field,
  children = 'Not confirmed',
}: NotConfirmedProps) {
  const theme = useTheme()
  const report = useReport()
  if (!report?.unconfirmed.has(field)) return null

  return (
    <Pressable
      role="button"
      aria-label={`${FIELD_LABEL[field]}: not confirmed. Do you know it?`}
      onPress={() => report.open(field)}
      hitSlop={8}
      style={LINK}
    >
      <Typography
        variant="labelSmall"
        color={theme.colors.primary}
        style={{ textDecorationLine: 'underline' }}
      >
        {children}
      </Typography>
    </Pressable>
  )
}
