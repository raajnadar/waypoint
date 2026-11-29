import { Platform } from 'react-native'
import { lampCss } from '../theme/motion'

/**
 * Where an animated SVG shape gets its stroke colour, so the colour fades on
 * `lamp` when the palette changes.
 *
 * On web, the animated `stroke` of an `@rootnative/inertia-svg` shape never
 * changes: Reanimated writes the mount colour back on each render, and
 * react-native-svg drops a colour string from an animation frame. So on web
 * the shape has no `stroke`. It takes the colour from a plain `G` around it,
 * and a CSS transition fades the `G` on the `lamp` curve. Native animates the
 * `stroke` of the shape.
 *
 * The CSS can't go on the shape: Reanimated passes its `style` on as an array,
 * and react-native-svg then writes the array into the DOM style as an index.
 * The types of `G` have no `style`, so the group props are a plain object.
 */
export function lampStroke(color: string): {
  group: object
  shape: { stroke?: string }
} {
  return Platform.OS === 'web'
    ? {
        group: { stroke: color, style: { transition: lampCss('stroke') } },
        shape: {},
      }
    : { group: {}, shape: { stroke: color } }
}
