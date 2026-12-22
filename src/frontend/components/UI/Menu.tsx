import {
  KeyboardEvent,
  MouseEvent,
  ReactNode,
  useLayoutEffect,
  useRef
} from 'react'
import { createPortal } from 'react-dom'

const MARGIN = 8

interface MenuProps {
  position: { top: number; left: number }
  onClose: () => void
  /** Buttons with the role of a menu item */
  children: ReactNode
}

export function Menu({ position, onClose, children }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null)

  const getItems = () =>
    Array.from(
      ref.current!.querySelectorAll<HTMLElement>(
        '[role^="menuitem"]:not(:disabled), input:not(:disabled)'
      )
    )

  useLayoutEffect(() => {
    const menu = ref.current!
    const opener = document.activeElement as HTMLElement | null
    const fit = (start: number, size: number, available: number) =>
      `${Math.max(MARGIN, Math.min(start, available - size - MARGIN))}px`
    menu.style.top = fit(position.top, menu.offsetHeight, window.innerHeight)
    menu.style.left = fit(position.left, menu.offsetWidth, window.innerWidth)
    getItems()[0]?.focus()
    return () => {
      if (opener?.isConnected) opener.focus()
    }
  }, [])

  const onKeyDown = (event: KeyboardEvent) => {
    const items = getItems()
    const current = items.indexOf(document.activeElement as HTMLElement)
    const targets: Record<string, number> = {
      ArrowDown: current + 1,
      ArrowUp: current - 1,
      Home: 0,
      End: -1
    }
    event.stopPropagation()
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      onClose()
    } else if (event.key in targets) {
      event.preventDefault()
      items.at(targets[event.key] % items.length)?.focus()
    }
  }

  const close = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    onClose()
  }

  return createPortal(
    <>
      <div className="Menu__backdrop" onClick={close} onContextMenu={close} />
      <div
        ref={ref}
        role="menu"
        className="Menu"
        onKeyDown={onKeyDown}
        onContextMenu={close}
      >
        {children}
      </div>
    </>,
    document.body
  )
}
