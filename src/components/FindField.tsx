import { useTheme } from '@rootnative/core'
import { IconButton } from '@rootnative/material3'
import { Icon } from '@rootnative/material3/icon'
import type { MaterialTheme } from '@rootnative/material3/theme'
import { useState, type ComponentRef, type Ref } from 'react'
import {
  Platform,
  TextInput,
  View,
  type TextInputProps,
  type TextStyle,
} from 'react-native'
import { Tip } from './Tip'

/** A find field wider than this is mostly empty. */
const FIND_MAX_WIDTH = 480

const FIND_STYLE = { flex: 1, maxWidth: FIND_MAX_WIDTH }

interface FindFieldProps extends Pick<
  TextInputProps,
  'autoFocus' | 'autoCapitalize'
> {
  query: string
  onChange: (query: string) => void
  /** The name of the field for a screen reader. */
  label: string
  placeholder: string
  ref?: Ref<ComponentRef<typeof TextInput>>
}

/** The height of the find field, the same as the buttons beside it. */
const FIND_HEIGHT = 40

/**
 * The find field. A plain `TextInput` in a box, not a `TextField`: the MD3
 * field is 56pt high at the least, and readers found it too large on the web.
 */
export function FindField({
  query,
  onChange,
  label,
  placeholder,
  ...inputProps
}: FindFieldProps) {
  const theme = useTheme<MaterialTheme>()
  const [focused, setFocused] = useState(false)
  const body = theme.typography.bodyMedium

  return (
    <View
      style={[
        FIND_STYLE,
        {
          height: FIND_HEIGHT,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingStart: 12,
          paddingEnd: 4,
          borderRadius: theme.shape.cornerMedium,
          borderWidth: 1,
          borderColor: focused ? theme.colors.primary : theme.colors.outline,
          backgroundColor: theme.colors.surfaceContainerLow,
        },
      ]}
    >
      <Icon source="magnify" size={20} color={theme.colors.onSurfaceVariant} />
      <TextInput
        value={query}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.onSurfaceVariant}
        accessibilityLabel={label}
        role="searchbox"
        inputMode="search"
        enterKeyHint="search"
        autoCapitalize="none"
        autoCorrect={false}
        {...inputProps}
        style={[
          {
            flex: 1,
            minWidth: 0,
            height: '100%',
            padding: 0,
            fontFamily: body.fontFamily,
            // 16: a smaller size makes Safari on iOS zoom the page on focus.
            fontSize: 16,
            color: theme.colors.onSurface,
          },
          // The box shows the focus, so the input needs no ring of its own.
          Platform.OS === 'web'
            ? ({ outlineStyle: 'none' } as unknown as TextStyle)
            : null,
        ]}
      />
      {query ? (
        <Tip text="Clear">
          <IconButton
            icon="close"
            variant="standard"
            size="extraSmall"
            accessibilityLabel="Clear the search"
            onPress={() => onChange('')}
          />
        </Tip>
      ) : null}
    </View>
  )
}
