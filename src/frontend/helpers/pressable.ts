import type { KeyboardEvent } from 'react'

/** Runs an action on Enter and Space, like a real button does */
export const onPressKey = (action: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  action()
}

/** Properties which make any element work like a button */
export const pressable = (action?: () => void) =>
  action
    ? {
        role: 'button',
        tabIndex: 0,
        onClick: action,
        onKeyDown: onPressKey(action)
      }
    : {}
