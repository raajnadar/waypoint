import { useEffect, useState } from 'react'

/**
 * The text after it stays the same for `delay` ms, so a list that filters on
 * it moves once per pause, not once per key.
 *
 * An empty text applies at once, and so does any text while `now` is true,
 * such as a query that comes from the URL and not from a key.
 */
export function useSettledText(text: string, delay: number, now = false) {
  const [settled, setSettled] = useState(text)

  // A state update in render: React renders again before it commits, so no
  // frame shows the old text.
  if ((now || text === '') && settled !== text) setSettled(text)

  useEffect(() => {
    if (settled === text) return
    const timer = setTimeout(() => setSettled(text), delay)
    return () => clearTimeout(timer)
  }, [text, delay, settled])

  return settled
}
