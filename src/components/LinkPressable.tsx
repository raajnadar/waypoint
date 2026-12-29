import { Motion } from '@rootnative/inertia'
import { Link, type Href } from 'expo-router'
import type { ComponentProps } from 'react'
import { Keyboard, Platform } from 'react-native'

type PressableProps = ComponentProps<typeof Motion.Pressable>

/**
 * A page with `pressWithKeyboard` keeps the keyboard up on a press, and it
 * would stay over the next screen. Web has no `pressWithKeyboard`.
 */
const closeKeyboard =
  Platform.OS === 'web' ? undefined : () => Keyboard.dismiss()

/**
 * A `Motion.Pressable` that opens `href`. On web it renders as an `<a href>`,
 * so Cmd-click, a new tab and Copy Link work.
 *
 * Keep the `onPress` on `Link`, also when it is `undefined`. On web, `Link`
 * gives its child one handler two times: as `onPress` and as `onClick`.
 * `@rootnative/web` runs both, so one click pushes the screen two times. The
 * `onPress` here replaces the first one, and only `onClick` opens the screen.
 *
 * `Slot` under `Link asChild` throws on an array `style`, so `style` must stay
 * one object.
 */
export function LinkPressable({
  href,
  ...props
}: PressableProps & { href: Href }) {
  return (
    <Link href={href} push asChild onPress={closeKeyboard}>
      <Motion.Pressable {...props} />
    </Link>
  )
}
