import { useThemeMode } from '@rootnative/core'
import { LoupeProbe } from '@rootnative/loupe-probe'
import { usePathname } from 'expo-router'
import { Platform } from 'react-native'

/**
 * On iOS, a native modal hides the root layout's probe from the tree that
 * loupe reads. The trek route is a `transparentModal` on native, so it renders
 * a probe of its own. loupe reads the last probe in the tree. Web pushes the
 * route, so the root probe stays visible there.
 */
export function ModalProbe() {
  const { scheme } = useThemeMode()
  const pathname = usePathname()
  if (Platform.OS === 'web') return null
  return <LoupeProbe route={pathname} colorScheme={scheme} />
}
