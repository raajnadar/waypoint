// Per-weight subpaths, not the package root: the root barrel ships each
// face of a family (some megabytes) and this theme uses 5.
import { IBMPlexSans_400Regular } from '@expo-google-fonts/ibm-plex-sans/400Regular'
import { IBMPlexSans_500Medium } from '@expo-google-fonts/ibm-plex-sans/500Medium'
import { IBMPlexSans_600SemiBold } from '@expo-google-fonts/ibm-plex-sans/600SemiBold'
import { Spectral_500Medium } from '@expo-google-fonts/spectral/500Medium'
import { Spectral_600SemiBold } from '@expo-google-fonts/spectral/600SemiBold'

/**
 * Each weight and italic registers as its own family, because React Native
 * does not synthesise them reliably and `TypographyToken` has no `fontStyle`
 * field. The scale names an exact face instead of setting `fontWeight`.
 */
export const FONTS = {
  Spectral_500Medium,
  Spectral_600SemiBold,
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
}

export const FACE = {
  serifMedium: 'Spectral_500Medium',
  serifSemiBold: 'Spectral_600SemiBold',
  sans: 'IBMPlexSans_400Regular',
  sansMedium: 'IBMPlexSans_500Medium',
  sansSemiBold: 'IBMPlexSans_600SemiBold',
} as const
