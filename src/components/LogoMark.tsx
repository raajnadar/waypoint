import { useThemeMode } from '@rootnative/core'
import { Platform, View, type ViewStyle } from 'react-native'
import Svg, { Path } from 'react-native-svg'

/**
 * The small form of the mark, the same as `public/favicon.svg`. At this size
 * the logo drops the dashed trail.
 */
const LAND =
  'M0 102 L22 66 L32 66 L44 80 L58 58 L66 62 L80 42 L96 42 L120 102 Z'
const PIN =
  'M88 2c-8.3 0-15 6.7-15 15 0 10 15 25 15 25s15-15 15-25c0-8.3-6.7-15-15-15z M93.5 17a5.5 5.5 0 1 0-11 0a5.5 5.5 0 1 0 11 0z'

const LAND_COLOR = { light: '#22362B', dark: '#EDE4D2' }
const PIN_COLOR = '#B4532A'

const WIDTH = 32
/** The mark fills y 2 to 102 of its 120-wide box. */
const HEIGHT = (WIDTH * 100) / 120

/**
 * The bar centres the slot on the title's line box, but the letters sit high
 * in that box, and each platform puts them at a different height. The lift
 * puts the base of the mountain on the baseline of the 22/28 Spectral title,
 * as measured on the web, iOS and Android.
 */
const LIFT = Platform.select({ ios: 9.3, android: 6.5, default: 7.3 })

/**
 * The bar adds 8 before the slot, so 4 puts the mark on the 12pt gutter. The
 * bar centres a slot narrower than 48, and 12 at the end fills it to 48.
 */
const SLOT: ViewStyle = {
  paddingStart: 4,
  paddingEnd: 12,
  transform: [{ translateY: -LIFT }],
}

/** The Waypoint mark, for the leading slot of the Home bar. */
export function LogoMark() {
  const { scheme } = useThemeMode()

  return (
    <View
      style={SLOT}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Waypoint"
    >
      <Svg width={WIDTH} height={HEIGHT} viewBox="0 2 120 100">
        <Path d={LAND} fill={LAND_COLOR[scheme]} />
        <Path d={PIN} fill={PIN_COLOR} fillRule="evenodd" />
      </Svg>
    </View>
  )
}
