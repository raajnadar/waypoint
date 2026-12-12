import { Typography } from '@rootnative/components'
import { View } from 'react-native'
import { capitalise, type Difficulty } from '../data/types'
import { useGradeColors } from '../theme/mode'

const DOT = 10

/**
 * The sign of a grade: a dot in the colour of the grade. The grade word
 * stays beside it, so a screen reader skips the sign, and a reader who can't
 * tell the colours apart reads the word.
 */
export function GradeMark({ grade }: { grade: Difficulty }) {
  const colors = useGradeColors()

  return (
    <View
      style={{
        width: DOT,
        height: DOT,
        borderRadius: DOT / 2,
        backgroundColor: colors[grade].mark,
      }}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  )
}

/** The grade word on the colour of the grade. */
export function GradePill({ grade }: { grade: Difficulty }) {
  const colors = useGradeColors()[grade]

  return (
    <View
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: colors.container,
      }}
    >
      <Typography variant="labelMediumEmphasized" color={colors.text}>
        {capitalise(grade)}
      </Typography>
    </View>
  )
}
