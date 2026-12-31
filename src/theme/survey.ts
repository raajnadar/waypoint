import type { TypographyToken } from '@rootnative/core'
import {
  applyRoundness,
  darkTheme,
  defaultTopAppBarTokens,
  lightTheme,
} from '@rootnative/material3/theme'
import type { MaterialTheme } from '@rootnative/material3/theme'
import type { Difficulty } from '../data/types'
import { FACE } from './fonts'

/**
 * "Survey" — the colours of a Survey of India topographic sheet, on a plain
 * field guide. The paper and ink stay. The type, the corners and the shadows
 * are those of an app, because readers said the printed-sheet look was hard
 * to scan.
 *
 * Every value below is a theme token. No component is forked or wrapped: the
 * same Card, Chip, AppBar and Typography that render Material Design 3 render
 * this. That is the point of the example.
 *
 * `surveyDark` is not an inversion of `surveyLight`. It is the same sheet read
 * under a head torch: the paper warmth stays, the ground drops to slate, and
 * the accent moves to the amber a torch casts.
 */

/** Sampled from a printed sheet, not picked from a colour wheel. */
const paper = '#EDE4D2' // aged sheet
const paperLow = '#E4D9C3' // fold shadow / recessed areas
const paperHigh = '#FBF7EE' // fresh card stock
const ink = '#3B3227' // iron-gall ink
const inkSoft = '#6B5D48' // secondary annotation
const sepia = '#9A4B22' // contour lines, the accent
const sepiaPale = '#D9BFA6' // contour tint
const graticule = '#C8B99C' // grid rules and hairlines
const water = '#5B7B8A' // rivers, cisterns
const errorInk = '#8C2F1F' // correction-stamp red

const lightColors: MaterialTheme['colors'] = {
  ...lightTheme.colors,

  primary: sepia,
  onPrimary: paperHigh,
  primaryContainer: sepiaPale,
  onPrimaryContainer: '#4A1F0B',

  secondary: water,
  onSecondary: paperHigh,
  // A sepia wash, not a tint of `secondary`: blue is reserved for water, so a
  // selected filter chip in river blue reads as a map feature. Deeper than
  // `sepiaPale` because a selected chip drops its border, which leaves the
  // fill alone to carry the state — 2.04:1 on the sheet, 5.45:1 for the label.
  secondaryContainer: '#C09A78',
  onSecondaryContainer: '#4A1F0B',

  tertiary: '#5E6B3A', // vegetation green
  onTertiary: paperHigh,
  tertiaryContainer: '#D2D6BA',
  onTertiaryContainer: '#2A3018',

  error: errorInk,
  onError: paperHigh,
  errorContainer: '#E8C9BF',
  onErrorContainer: '#4A130A',

  background: paper,
  onBackground: ink,

  // Higher containers are lighter, the opposite of the MD3 dark ramp: the
  // ramp reads as sheets of paper stacked on a desk.
  surface: paper,
  onSurface: ink,
  surfaceDim: '#DCCFB5',
  surfaceBright: '#F7F2E7',
  surfaceContainerLowest: '#FBF7EE',
  surfaceContainerLow: paperHigh,
  surfaceContainer: '#EFE7D6',
  surfaceContainerHigh: paperLow,
  surfaceContainerHighest: '#DACDB4',

  surfaceVariant: '#DFD3BB',
  onSurfaceVariant: inkSoft,

  outline: graticule,
  outlineVariant: '#DBCFB6',

  inverseSurface: ink,
  inverseOnSurface: paper,
  inversePrimary: '#E9A882',

  surfaceTint: sepia,
  shadow: '#2A2118',
  scrim: 'rgba(42, 33, 24, 0.55)',
}

const slate = '#1C1A17' // ground: warm, never pure black
const slateLow = '#161412' // recessed
const slateHigh = '#252220' // raised card stock
const slateHigher = '#2E2A26'
const lamp = '#E08A3C' // head-torch amber, the night accent
const chalk = '#E4DAC8' // text: bone, not white
const chalkSoft = '#A2988A' // secondary annotation
const graticuleNight = '#453F38' // grid rules in the dark

const darkColors: MaterialTheme['colors'] = {
  ...darkTheme.colors,

  primary: lamp,
  onPrimary: '#2A1704',
  primaryContainer: '#573014',
  onPrimaryContainer: '#F6D3B4',

  secondary: '#8FADB9', // moonlit water
  onSecondary: '#16262D',
  // Same reasoning as the light sheet: amber rather than moonlit water, and
  // deepened past `primaryContainer`. 2.29:1 on the slate, 5.39:1 for the label.
  secondaryContainer: '#7D461C',
  onSecondaryContainer: '#F6D3B4',

  tertiary: '#9DAA76', // vegetation, desaturated at night
  onTertiary: '#1F2610',
  tertiaryContainer: '#3D472A',
  onTertiaryContainer: '#DCE4C4',

  error: '#E2705C',
  onError: '#2D0A05',
  errorContainer: '#5C2318',
  onErrorContainer: '#F7CFC6',

  background: slate,
  onBackground: chalk,

  surface: slate,
  onSurface: chalk,
  surfaceDim: '#141210',
  surfaceBright: '#3A3531',
  surfaceContainerLowest: slateLow,
  surfaceContainerLow: slateHigh,
  surfaceContainer: '#221F1C',
  surfaceContainerHigh: slateHigher,
  surfaceContainerHighest: '#38332E',

  surfaceVariant: '#3A342D',
  onSurfaceVariant: chalkSoft,

  outline: graticuleNight,
  outlineVariant: '#332E29',

  inverseSurface: chalk,
  inverseOnSurface: slate,
  inversePrimary: sepia,

  surfaceTint: lamp,
  shadow: '#000000',
  scrim: 'rgba(0, 0, 0, 0.66)',
}

function token(
  fontFamily: string,
  fontSize: number,
  lineHeight: number,
  letterSpacing = 0,
): TypographyToken {
  // The font file carries the weight, not this field — see `FACE`.
  return { fontFamily, fontSize, fontWeight: '400', lineHeight, letterSpacing }
}

/**
 * Two faces. The serif names the land: the range and each trek. The sans
 * carries everything a reader scans: labels, figures, buttons and body text.
 */
const typography: MaterialTheme['typography'] = {
  displayLarge: token(FACE.serifSemiBold, 54, 60, -1),
  displayMedium: token(FACE.serifSemiBold, 44, 50, -0.6),
  displaySmall: token(FACE.serifSemiBold, 35, 42, -0.3),

  headlineLarge: token(FACE.serifSemiBold, 31, 38, -0.2),
  // The title of the large bar on the Home screen.
  headlineMedium: token(FACE.serifSemiBold, 26, 32, -0.1),
  headlineSmall: token(FACE.serifSemiBold, 23, 28, 0),

  titleLarge: token(FACE.serifSemiBold, 22, 28, 0),
  titleMedium: token(FACE.sansSemiBold, 16, 22, 0),
  titleSmall: token(FACE.sansMedium, 15, 20, 0),

  bodyLarge: token(FACE.sans, 16, 24, 0),
  bodyMedium: token(FACE.sans, 14.5, 21, 0),
  bodySmall: token(FACE.sans, 13.5, 20, 0),

  labelLarge: token(FACE.sansMedium, 14.5, 20, 0),
  labelMedium: token(FACE.sansMedium, 13, 17, 0),
  labelSmall: token(FACE.sans, 12.5, 16, 0),

  displayLargeEmphasized: token(FACE.serifSemiBold, 54, 60, -1),
  displayMediumEmphasized: token(FACE.serifSemiBold, 44, 50, -0.6),
  displaySmallEmphasized: token(FACE.serifSemiBold, 35, 42, -0.3),
  headlineLargeEmphasized: token(FACE.serifSemiBold, 31, 38, -0.2),
  headlineMediumEmphasized: token(FACE.serifSemiBold, 26, 32, -0.1),
  headlineSmallEmphasized: token(FACE.serifSemiBold, 23, 28, 0),
  titleLargeEmphasized: token(FACE.serifSemiBold, 22, 28, 0),
  titleMediumEmphasized: token(FACE.sansSemiBold, 16, 22, 0),
  titleSmallEmphasized: token(FACE.sansSemiBold, 15, 20, 0),
  bodyLargeEmphasized: token(FACE.sansMedium, 16, 24, 0),
  bodyMediumEmphasized: token(FACE.sansMedium, 14.5, 21, 0),
  bodySmallEmphasized: token(FACE.sansMedium, 13.5, 20, 0),
  labelLargeEmphasized: token(FACE.sansSemiBold, 14.5, 20, 0),
  labelMediumEmphasized: token(FACE.sansSemiBold, 13, 17, 0),
  labelSmallEmphasized: token(FACE.sansSemiBold, 12.5, 16, 0),
}

const shape = applyRoundness(1)

/** A soft shadow under a card, tinted with the ink and not with black. */
function soft(shadowColor: string) {
  return (height: number, opacity: number) => ({
    shadowColor,
    shadowOffset: { width: 0, height },
    shadowOpacity: opacity,
    shadowRadius: height * 2.5,
    elevation: height,
  })
}

function elevationSet(
  shadowColor: string,
  scale: number,
): MaterialTheme['elevation'] {
  const at = soft(shadowColor)
  return {
    level0: at(0, 0),
    level1: at(2, 0.1 * scale),
    level2: at(3, 0.12 * scale),
    level3: at(4, 0.14 * scale),
    level4: at(6, 0.16 * scale),
    level5: at(8, 0.18 * scale),
  }
}

const shared = {
  typography,
  shape,
  // Tighter than MD3: a label sits close to the figure it names.
  spacing: { xs: 3, sm: 6, md: 10, lg: 16, xl: 24 },

  // 8 + 4 sums to the 12 of the phone gutter in `useSheetContentStyle`, so
  // the title lands on the same vertical as the caption under it, expanded and
  // collapsed. `useSheetBarInset` pads the bar out to each wider gutter.
  //
  // The large bar is shorter than the MD3 152, with less room under its
  // title. The MD3 values left a 48pt gap between the title and the caption
  // under it, so the caption read as a separate block, not as the title's
  // annotation.
  topAppBar: {
    ...defaultTopAppBarTokens,
    horizontalPadding: 8,
    titleStartInset: 4,
    largeContainerHeight: 104,
    largeTitleBottomPadding: 8,
  },
}

export const surveyLight: MaterialTheme = {
  ...lightTheme,
  ...shared,
  colors: lightColors,
  elevation: elevationSet('#2A2118', 1),
}

export const surveyDark: MaterialTheme = {
  ...darkTheme,
  ...shared,
  colors: darkColors,
  // A shadow needs more weight to stay visible on a dark ground.
  elevation: elevationSet('#000000', 2.2),
}

export interface ContourRamp {
  line: string
  tint: string
  grid: string
  water: string
  ink: string
  paper: string
}

/** Ramp for contour lines and hairline rules drawn in SVG, per theme. */
export const CONTOUR: Record<'light' | 'dark', ContourRamp> = {
  light: {
    line: sepia,
    tint: sepiaPale,
    grid: graticule,
    water,
    ink,
    paper,
  },
  dark: {
    line: lamp,
    tint: '#573014',
    grid: graticuleNight,
    water: '#8FADB9',
    ink: chalk,
    paper: slate,
  },
}

export interface GradeColors {
  /** The text on `container`: 7:1 or more in both themes. */
  text: string
  container: string
  /** A dot or a map symbol on the page ground. */
  mark: string
}

/**
 * The colour of each grade. The three also differ in lightness, and the grade
 * word always stands beside the colour, so the colour never carries the grade
 * alone.
 */
export const GRADE: Record<
  'light' | 'dark',
  Record<Difficulty, GradeColors>
> = {
  light: {
    easy: { text: '#24481A', container: '#CFE3BF', mark: '#4E7A3A' },
    moderate: { text: '#5C3D00', container: '#F3D9A4', mark: '#B57A0C' },
    hard: { text: '#6B1A10', container: '#F0C4BA', mark: '#A33A2A' },
  },
  dark: {
    easy: { text: '#CFE3BF', container: '#2C4421', mark: '#8DB873' },
    moderate: { text: '#F3D9A4', container: '#55400F', mark: '#E0A93C' },
    hard: { text: '#F5C9C0', container: '#5C2318', mark: '#E2705C' },
  },
}

/** The box of a safety note. Amber, apart from the accent and from `error`. */
export const CAUTION: Record<
  'light' | 'dark',
  { text: string; container: string }
> = {
  light: { text: '#4A3200', container: '#F6E3B8' },
  dark: { text: '#F3DFA8', container: '#4A3A12' },
}
