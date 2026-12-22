import { RefObject, useEffect, useState } from 'react'

const MARGIN = '800px'

type Callback = (isNear: boolean, height: number) => void

const callbacks = new WeakMap<Element, Callback>()
let observer: IntersectionObserver | undefined

// One observer for every card. The body is what scrolls, so the margin only
// has an effect with it as the root.
function getObserver() {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting, boundingClientRect } of entries) {
        callbacks.get(target)?.(isIntersecting, boundingClientRect.height)
      }
    },
    { root: document.body, rootMargin: MARGIN }
  )
  return observer
}

/**
 * Tells whether an element is on screen or close to it, so that what is far
 * away does not have to exist.
 * @returns The height is the last one the element had while it was near
 */
export function useIsNearViewport(ref: RefObject<HTMLElement>) {
  const [state, setState] = useState<{ isNear: boolean; height?: number }>({
    isNear: false
  })

  useEffect(() => {
    const element = ref.current
    if (!element) return

    callbacks.set(element, (isNear, height) =>
      setState((current) => {
        if (current.isNear === isNear) return current
        if (isNear) return { isNear }
        // Keyboard and controller navigation continue from the focused card
        if (element.contains(document.activeElement)) return current
        return { isNear, height }
      })
    )
    getObserver().observe(element)

    return () => {
      getObserver().unobserve(element)
      callbacks.delete(element)
    }
  }, [])

  return state
}
