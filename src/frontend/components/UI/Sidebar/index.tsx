import React, { useContext, useEffect, useState } from 'react'
import classNames from 'classnames'

import CurrentDownload from './components/CurrentDownload'
import SidebarLinks from './components/SidebarLinks'
import './index.scss'
import HeroicVersion from './components/HeroicVersion'
import SidebarTour, { SIDEBAR_TOUR_ID } from './components/SidebarTour'
import { DMQueueElement, DownloadManagerState } from 'common/types'

import HeroicIcon from 'frontend/assets/heroic-icon.svg?react'
import { useLocation, useNavigate } from 'react-router-dom'
import ContextProvider from 'frontend/state/ContextProvider'
import { useTour } from 'frontend/state/TourContext'
import { WebviewTag } from 'electron'

const defaultWidth = 240
const minWidth = 160
const maxWidth = 400

const storedWidth = () => {
  const width = Number(localStorage.getItem('sidebar-width'))
  return width >= minWidth ? width : defaultWidth
}

export default React.memo(function Sidebar() {
  const [width, setWidth] = useState(storedWidth)
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const [isResizing, setIsResizing] = useState(false)
  const { isTourActive } = useTour()
  const [currentDMElement, setCurrentDMElement] = useState<DMQueueElement>()
  const [dmState, setDmState] = useState<DownloadManagerState>('idle')

  const navigate = useNavigate()
  const { pathname } = useLocation()

  // Only the icons take up space. The labels open over the page while the
  // sidebar is used with the mouse, the keyboard or a controller.
  const isOpen =
    isHovered || isFocused || isResizing || isTourActive(SIDEBAR_TOUR_ID)

  // The focus stays on the link that was used, the page should be visible then
  useEffect(() => setIsFocused(false), [pathname])

  // A Steam move reports progress but is not in the download queue; show it in
  // the same spot when nothing is downloading.
  const { libraryStatus } = useContext(ContextProvider)
  const movingGame = libraryStatus.find(
    (game) => game.status === 'moving' && game.runner === 'steam'
  )

  useEffect(() => {
    window.api
      .getDMQueueInformation()
      .then(({ elements, state }) => {
        setCurrentDMElement(elements[0])
        setDmState(state)
      })
      .catch((error) => {
        console.error('Failed to get DM queue information:', error)
      })

    const removeHandleDMQueueInformation = window.api.handleDMQueueInformation(
      (e, elements, state) => {
        setCurrentDMElement(elements[0])
        setDmState(state)
      }
    )

    return () => {
      removeHandleDMQueueInformation()
    }
  }, [])

  useEffect(() => {
    window.api.handleGoToScreen((e, screen) => {
      // handle navigate to screen
      navigate(screen, { state: { fromGameCard: false } })
    })
  }, [])

  const handleDragStart = () => {
    const isRTL = document.getElementById('app')?.classList.contains('isRTL')
    // Otherwise it takes the mouse events
    const webview = document.querySelector<WebviewTag>('webview')
    if (webview) webview.style.pointerEvents = 'none'
    setIsResizing(true)

    let newWidth = width
    const onMouseMove = ({ clientX }: MouseEvent) => {
      const position = isRTL ? window.innerWidth - clientX : clientX
      newWidth = Math.min(Math.max(position, minWidth), maxWidth)
      setWidth(newWidth)
    }
    const finishDrag = () => {
      document.body.removeEventListener('mousemove', onMouseMove)
      document.body.removeEventListener('mouseup', finishDrag)
      document.body.removeEventListener('mouseleave', finishDrag)
      localStorage.setItem('sidebar-width', newWidth.toString())
      if (webview) webview.style.pointerEvents = 'auto'
      setIsResizing(false)
    }
    document.body.addEventListener('mousemove', onMouseMove)
    document.body.addEventListener('mouseup', finishDrag)
    document.body.addEventListener('mouseleave', finishDrag)
  }

  return (
    <div className="SidebarRail">
      <aside
        className={classNames('Sidebar', isOpen ? 'open' : 'collapsed')}
        style={{ '--sidebar-width': `${width}px` } as React.CSSProperties}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={({ target }) => {
          // Not after a click, or it would stay open
          if (target.matches(':focus-visible')) setIsFocused(true)
        }}
        onBlur={({ currentTarget, relatedTarget }) => {
          if (!currentTarget.contains(relatedTarget)) setIsFocused(false)
        }}
      >
        <div className="Sidebar__brand" data-tour="sidebar-brand">
          <HeroicIcon className="heroicIcon" />
        </div>
        <SidebarLinks />
        <div className="currentDownloads" data-tour="sidebar-current-download">
          {currentDMElement && (
            <CurrentDownload
              key={currentDMElement.params.appName}
              appName={currentDMElement.params.appName}
              runner={currentDMElement.params.runner}
              state={dmState}
            />
          )}
          {!currentDMElement && movingGame?.runner && (
            <CurrentDownload
              key={`moving-${movingGame.appName}`}
              appName={movingGame.appName}
              runner={movingGame.runner}
              moving
            />
          )}
        </div>
        <HeroicVersion />
        <div className="resizer" onMouseDown={handleDragStart} />
        <SidebarTour isCollapsed={!isOpen} />
      </aside>
    </div>
  )
})
