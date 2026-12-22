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
  // The menu is only added once it is used, there is one for every card
  const [position, setPosition] = React.useState<{ top: number; left: number }>()
  const [isOpen, setIsOpen] = React.useState(false)
  const hasVisibleItems =
    typeof items === 'function' || items.some((item) => item.show)

  const handleContextMenu = (event: React.MouseEvent) => {
    if (!hasVisibleItems) return
    event.preventDefault()
    setPosition({ top: event.clientY - 2, left: event.clientX })
    setIsOpen(!isOpen)
  }

  const handleClose = () => setIsOpen(false)

  return (
    <div
      className={className}
      onContextMenu={handleContextMenu}
      style={{ cursor: hasVisibleItems ? 'context-menu' : undefined }}
    >
      {children}
      {position && (
        <Menu
          open={isOpen}
          onClose={handleClose}
          anchorReference="anchorPosition"
          className="contextMenu"
          anchorPosition={position}
        >
          {(typeof items === 'function' ? items() : items).map(
            ({ label, onclick, show, icon, tone = 'default' }, i) =>
              show && (
                <MenuItem
                  key={i}
                  className={
                    tone === 'danger' ? 'contextMenu__item--danger' : undefined
                  }
                  onClick={() => {
                    handleClose()
                    onclick()
                  }}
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
