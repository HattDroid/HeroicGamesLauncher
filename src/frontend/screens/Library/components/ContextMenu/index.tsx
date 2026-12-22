import React, { type ReactElement } from 'react'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import './index.css'
import { ListItemIcon } from '@mui/material'

export interface Item {
  icon: ReactElement
  label: string
  onclick: () => void
  show: boolean
  tone?: 'default' | 'danger'
}

interface Props {
  children: React.ReactNode
  /** A function is only called once the menu opens */
  items: Item[] | (() => Item[])
  className?: string
}

function ContextMenu({ children, items, className }: Props) {
  const [contextMenu, setContextMenu] = React.useState<{
    mouseX: number
    mouseY: number
  } | null>(null)
  // The menu stays after its first use, for the closing animation
  const [wasOpened, setWasOpened] = React.useState(false)
  const hasVisibleItems =
    typeof items === 'function' || items.some((item) => item.show)

  const handleContextMenu = (event: React.MouseEvent) => {
    if (!hasVisibleItems) return

    event.preventDefault()
    setWasOpened(true)
    setContextMenu(
      contextMenu === null
        ? {
            mouseX: event.clientX,
            mouseY: event.clientY - 2
          }
        : null
    )
  }

  const handleClose = () => {
    setContextMenu(null)
  }

  const handleClick = (callback: { (): void }) => {
    handleClose()
    callback()
  }

  return (
    <div
      className={className}
      onContextMenu={handleContextMenu}
      style={{ cursor: hasVisibleItems ? 'context-menu' : undefined }}
    >
      {children}
      {wasOpened && (
        <Menu
          open={contextMenu !== null}
          onClose={handleClose}
          anchorReference="anchorPosition"
          className="contextMenu"
          anchorPosition={
            contextMenu !== null
              ? { top: contextMenu.mouseY, left: contextMenu.mouseX }
              : { top: 0, left: 0 }
          }
        >
          {(typeof items === 'function' ? items() : items).map(
            ({ label, onclick, show, icon, tone = 'default' }, i) =>
              show && (
                <MenuItem
                  key={i}
                  className={
                    tone === 'danger' ? 'contextMenu__item--danger' : undefined
                  }
                  onClick={() => handleClick(onclick)}
                >
                  <ListItemIcon>{icon}</ListItemIcon>
                  {label}
                </MenuItem>
              )
          )}
        </Menu>
      )}
    </div>
  )
}

export default React.memo(ContextMenu)
