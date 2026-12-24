import { Motion } from '@rootnative/inertia'
import { Link, type Href } from 'expo-router'
import type { ComponentProps } from 'react'
import { Keyboard, Platform } from 'react-native'

type PressableProps = ComponentProps<typeof Motion.Pressable>

/**
 * The child of `<Link asChild>`. On web, `Link` gives its child one handler
 * two times: as `onPress` and as `onClick`. react-native-web drops the
 * `onClick` of a pressable, but `@rootnative/web` passes it to the element.
 * Then one click pushed the screen two times, and Back needed two presses.
 * This drops the `onClick`, so only `onPress` opens the screen.
 */
function SinglePress({
  onClick: _onClick,
  ...props
}: PressableProps & { onClick?: unknown }) {
  return <Motion.Pressable {...props} />
}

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
 * `Slot` under `Link asChild` throws on an array `style`, so `style` must stay
 * one object.
 */
export function LinkPressable({
  href,
  ...props
}: PressableProps & { href: Href }) {
  return (
    <Link href={href} push asChild onPress={closeKeyboard}>
      <SinglePress {...props} />
    </Link>
  )
}
