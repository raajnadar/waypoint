import { useTheme } from '@rootnative/core'
import { Row, Typography } from '@rootnative/material3'
import type { MaterialTheme } from '@rootnative/material3/theme'
import { useState } from 'react'
import { Platform, TextInput, type TextStyle } from 'react-native'

/** The same height as the find field. */
const HEIGHT = 40

interface KmFieldProps {
  /** Whole kilometres as typed. Empty shows `placeholder`. */
  value: string
  onChange: (value: string) => void
  /** The text before the box, and the name for a screen reader. */
  label: string
  placeholder: string
}

/** A short field for a whole number of kilometres, from 1 to 999. */
export function KmField({ value, onChange, label, placeholder }: KmFieldProps) {
  const theme = useTheme<MaterialTheme>()
  const [focused, setFocused] = useState(false)

  return (
    <Row gap="sm" align="center">
      <Typography variant="bodyMedium">{label}</Typography>
      <TextInput
        value={value}
        // Stops at the first sign that isn't a digit, so a pasted `7.5` gives
        // 7, not 75.
        onChangeText={(text) =>
          onChange(
            text
              .trim()
              .replace(/^0+/, '')
              .match(/^\d{0,3}/)?.[0] ?? '',
          )
        }
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.onSurfaceVariant}
        accessibilityLabel={`${label}, in kilometres`}
        inputMode="numeric"
        enterKeyHint="done"
        autoCorrect={false}
        style={[
          {
            width: 72,
            height: HEIGHT,
            paddingHorizontal: 12,
            paddingVertical: 0,
            borderRadius: theme.shape.cornerMedium,
            borderWidth: 1,
            borderColor: focused ? theme.colors.primary : theme.colors.outline,
            backgroundColor: theme.colors.surfaceContainerLow,
            fontFamily: theme.typography.bodyMedium.fontFamily,
            // 16: a smaller size makes Safari on iOS zoom the page on focus.
            fontSize: 16,
            color: theme.colors.onSurface,
          },
          // The border shows the focus, so the input needs no ring of its own.
          Platform.OS === 'web'
            ? ({ outlineStyle: 'none' } as unknown as TextStyle)
            : null,
        ]}
      />
      <Typography variant="bodyMedium">km</Typography>
    </Row>
  )
}
