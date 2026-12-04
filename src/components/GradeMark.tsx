import { useTheme } from '@rootnative/core'
import { View, type ViewStyle } from 'react-native'
import type { Difficulty } from '../data/types'

const LEVEL: Record<Difficulty, number> = { easy: 1, moderate: 2, hard: 3 }

const BAR_HEIGHTS = [6, 9, 12]

const ROW: ViewStyle = { flexDirection: 'row', alignItems: 'flex-end', gap: 2 }

/**
 * The sign of a grade: three rising bars, one filled for easy, two for
 * moderate, three for hard. The count carries the grade, so a reader who
 * can't tell the colours apart still reads it. The grade word stays beside
 * it, so a screen reader skips the sign.
 */
export function GradeMark({ grade }: { grade: Difficulty }) {
  const theme = useTheme()
  const color = {
    easy: theme.colors.tertiary,
    moderate: theme.colors.primary,
    hard: theme.colors.error,
  }[grade]

  return (
    <View
      style={ROW}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {BAR_HEIGHTS.map((height, index) => (
        <View
          key={height}
          style={{
            width: 4,
            height,
            backgroundColor:
              index < LEVEL[grade] ? color : theme.colors.outlineVariant,
          }}
        />
      ))}
    </View>
  )
}
