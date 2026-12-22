import React, {
  MouseEventHandler,
  ReactNode,
  useContext,
  useEffect,
  useState,
  lazy,
  Suspense
} from 'react'
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Download,
  Power,
  Gamepad2,
  Settings as SettingsIcon,
  Store,
  Accessibility,
  Wine,
  Tag,
  Pin,
  PinOff
} from 'lucide-react'
import { getGameInfo, handleQuit } from 'frontend/helpers'
import { hasProgress } from 'frontend/hooks/hasProgress'
import { useInstallProgress } from 'frontend/state/InstallProgress'
import { DownloadManagerState, Runner, DMQueueElement } from 'common/types'
import { Icon } from 'frontend/components/UI/basics'
import { ProgressBar } from 'frontend/components/UI/UpdateComponent'
import {
  TourButton,
  SIDEBAR_TOUR_ID,
  SidebarTour,
  useIsTourActive
} from 'frontend/components/Tour'
import { useTranslation } from 'react-i18next'
import classNames from 'classnames'
import HeroicIcon from 'frontend/assets/heroic-icon.svg?react'
import ContextProvider from 'frontend/state/ContextProvider'
import { WebviewTag } from 'electron'

interface SidebarItemProps {
  label: string
  url?: string
  icon?: ReactNode
  badge?: ReactNode
  isActiveFallback?: boolean
  onClick?: MouseEventHandler
  className?: string
  elementType?: 'a' | 'button'
  dataTour?: string
}

export function SidebarItem({
  icon,
  label,
  badge,
  url = '',
  isActiveFallback = false,
  onClick,
  className,
  elementType,
  dataTour
}: SidebarItemProps) {
  const itemContent = (
    <>
      {icon && <div className="Sidebar__itemIcon">{icon}</div>}
      <span>{label}</span>
      {badge !== undefined && badge !== null && (
        <span className="Sidebar__itemBadge">{badge}</span>
      )}
    </>
  )

  switch (elementType) {
    case 'button':
      return (
        <button
          className="Sidebar__item"
          onClick={onClick}
          data-tour={dataTour}
        >
          {itemContent}
        </button>
      )
    default:
      return (
        <NavLink
          className={({ isActive }) =>
            classNames('Sidebar__item', className, {
              active: isActive || isActiveFallback
            })
          }
          to={url}
          onClick={onClick}
          data-tour={dataTour}
        >
          {itemContent}
        </NavLink>
      )
  }
}

type Props = {
  appName: string
  runner: Runner
  state?: DownloadManagerState
  /** A game being moved, not a download-queue entry. */
  moving?: boolean
}

export const CurrentDownload = React.memo(function CurrentDownload({
  appName,
  runner,
  state,
  moving = false
}: Props) {
  const [progress] = hasProgress(appName, runner)
  const liveProgress = useInstallProgress((s) => s[`${appName}_${runner}`])
  const isPaused = state ? ['idle', 'paused'].includes(state) : false
  const hasStarted =
    Boolean(liveProgress?.downSpeed) || Boolean(liveProgress?.percent)
  const isPreparing = !isPaused && !hasStarted
  const [gameTitle, setGameTitle] = useState('')
  const { libraryStatus } = useContext(ContextProvider)
  const { t } = useTranslation()

  useEffect(() => {
    const getGameTitle = async () => {
      // Hack for EOS Overlay. Not sure if this can be done better
      let title
      if (
        appName === '98bc04bc842e4906993fd6d6644ffb8d' &&
        runner === 'legendary'
      ) {
        title = 'EOS Overlay'
      } else {
        title = (await getGameInfo(appName, runner))!.title
      }
      setGameTitle(title)
    }
    getGameTitle()
  }, [appName])

  function getStatus() {
    if (isPaused) {
      return t('queue.label.paused', 'Paused')
    }
    if (isPreparing) {
      return t('status.preparing', 'Preparing…')
    }
    if (moving) {
      return t('gamepage:status.moving-short', 'Moving')
    }
    return progress.percent && progress.percent > 98
      ? t('status.processing', 'Processing files, please wait')
      : t('status.installing', 'Installing')
  }

  if (!libraryStatus.length) {
    return null
  }

  return (
    <Link
      to={moving ? `/gamepage/${runner}/${appName}` : `/download-manager`}
      className="currentDownload"
    >
      <span className="statusIcon" title={`${getStatus()} - ${gameTitle}`}>
        <Icon glyph={Download} size="xl" />
        <span className="statusIcon__percent">
          {Math.round(progress.percent ?? 0)}%
        </span>
      </span>

      <div className="full-size">
        <span className="gameTitle">{gameTitle ?? 'GameName'}</span>
        <span className="downloadStatus">{getStatus()}</span>
        <ProgressBar
          tone={isPreparing || isPaused ? 'warning' : 'success'}
          showValue
          value={isPreparing ? undefined : progress.percent}
          label={getStatus()}
        />
      </div>
    </Link>
  )
})

const ChangelogModal = lazy(() =>
  import('frontend/components/UI/ChangelogModal').then((module) => ({
    default: module.ChangelogModal
  }))
)

const storage = window.localStorage
const lastVersion = storage.getItem('last_version')?.replaceAll('"', '')

export const HeroicVersion = React.memo(function HeroicVersion() {
  const { t } = useTranslation()
  const [heroicVersion, setHeroicVersion] = useState('')
  const [showChangelogModal, setShowChangelogModal] = useState(true)
  const [showChangelogModalOnClick, setShowChangelogModalOnClick] =
    useState(false)

  const { hideChangelogsOnStartup, lastChangelogShown, setLastChangelogShown } =
    useContext(ContextProvider)

  useEffect(() => {
    void window.api.getHeroicVersion().then((version) => {
      if (version !== lastVersion) {
        window.api.logInfo('Updated to a new version, cleaaning up the cache.')
        window.api.clearCache(false, true)
      }
      storage.setItem('last_version', JSON.stringify(version))
      setHeroicVersion(version)
    })
  }, [])

  return (
    <div className="heroicVersionContainer" data-tour="sidebar-version">
      {((showChangelogModal &&
        !hideChangelogsOnStartup &&
        heroicVersion !== lastChangelogShown) ||
        showChangelogModalOnClick) && (
        <Suspense fallback={null}>
          <ChangelogModal
            onClose={() => {
              setShowChangelogModal(false)
              setShowChangelogModalOnClick(false)
              setLastChangelogShown(heroicVersion)
            }}
          />
        </Suspense>
      )}
      <div className="heroicVersionWrapper">
        <span
          className="heroicVersion"
          role="link"
          tabIndex={0}
          title={t(
            'info.heroic.click-to-see-changelog',
            'Click to see changelog'
          )}
          onClick={() => setShowChangelogModalOnClick((current) => !current)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              setShowChangelogModalOnClick((current) => !current)
            }
          }}
        >
          <span className="heroicVersion__title">
            <span>{t('info.heroic.version', 'Zero version')}: </span>
          </span>
          <strong>{heroicVersion}</strong>
        </span>
        <TourButton tourId={SIDEBAR_TOUR_ID} className="sidebar-tour-button" />
      </div>
    </div>
  )
})

interface QuitButtonProps {
  dataTour?: string
}

export const QuitButton: React.FC<QuitButtonProps> = ({ dataTour }) => {
  const { t } = useTranslation()
  const { showDialogModal } = useContext(ContextProvider)

  const handleQuitButton = () => {
    showDialogModal({
      title: t('userselector.quit', 'Quit'),
      message: t('userselector.quitMessage', 'Are you sure you want to quit?'),
      buttons: [
        {
          text: t('userselector.quit', 'Quit'),
          onClick: handleQuit
        },
        {
          text: t('userselector.cancel', 'Cancel'),
          onClick: () => null
        }
      ]
    })
  }

  return (
    <button
      className="Sidebar__item"
      onClick={() => handleQuitButton()}
      data-tour={dataTour}
    >
      <div className="Sidebar__itemIcon">
        <Power size={20} strokeWidth={1.75} aria-hidden />
      </div>
      <span>{t('userselector.quit', 'Quit')}</span>
    </button>
  )
}

export function SidebarLinks() {
  const { t } = useTranslation()
  const location = useLocation() as { pathname: string }

  const {
    amazon,
    epic,
    gog,
    zoom,
    itchio,
    humbleBundle,
    platform,
    disableDiscounts,
    refreshLibrary,
    libraryStatus
  } = useContext(ContextProvider)

  const activeDownloads = libraryStatus.filter(
    (st) => st.status === 'installing' || st.status === 'queued'
  ).length

  const isSettings = location.pathname.includes('settings')
  const isWin = platform === 'win32'

  async function handleRefresh() {
    localStorage.setItem('scrollPosition', '0')

    const shouldRefresh =
      (epic.username && !epic.library.length) ||
      (gog.username && !gog.library.length) ||
      (amazon.user_id && !amazon.library.length) ||
      (zoom.username && !zoom.library.length) ||
      (itchio.username && !itchio.library.length) ||
      (humbleBundle.email && !humbleBundle.library.length)
    if (shouldRefresh) {
      return refreshLibrary({ runInBackground: true })
    }
    return
  }

  return (
    <div
      className="SidebarLinks Sidebar__section scrollbar--none"
      data-tour="sidebar-menu"
    >
      <div className="Sidebar__sectionLabel" data-tour="sidebar-general-label">
        {t('General', 'General')}
      </div>
      <SidebarItem
        isActiveFallback={location.pathname.includes('gamepage')}
        url="/"
        icon={<Icon glyph={Gamepad2} />}
        label={t('Library')}
        onClick={async () => handleRefresh()}
        dataTour="sidebar-library"
      />

      <SidebarItem
        isActiveFallback={
          location.pathname.includes('store') ||
          location.pathname.includes('login')
        }
        url="/login"
        icon={<Icon glyph={Store} />}
        label={t('stores', 'Stores')}
        dataTour="sidebar-stores"
      />
      {!disableDiscounts && (
        <SidebarItem
          url="/discounts"
          icon={<Icon glyph={Tag} />}
          label={t('discounts.sidebar', 'Deals')}
          dataTour="sidebar-discounts"
        />
      )}

      <SidebarItem
        url="/download-manager"
        icon={<Icon glyph={Download} />}
        label={t('download-manager.link', 'Downloads')}
        badge={activeDownloads > 0 ? activeDownloads : undefined}
        dataTour="sidebar-downloads"
      />

      {!isWin && (
        <SidebarItem
          url="/wine-manager"
          icon={<Icon glyph={Wine} />}
          label={t('wine.manager.link', 'Wine manager')}
          dataTour="sidebar-wine"
        />
      )}

      <SidebarItem
        url="/accessibility"
        icon={<Icon glyph={Accessibility} />}
        label={t('accessibility.title', 'Accessibility')}
        dataTour="sidebar-accessibility"
      />

      <SidebarItem
        isActiveFallback={isSettings}
        icon={<Icon glyph={SettingsIcon} />}
        label={t('Settings', 'Settings')}
        url="/settings/general"
        dataTour="sidebar-settings"
      />

      <QuitButton dataTour="sidebar-quit" />
    </div>
  )
}

const defaultWidth = 240
const minWidth = 160
const maxWidth = 400

const storedWidth = () => {
  const width = Number(localStorage.getItem('sidebar-width'))
  return width >= minWidth ? width : defaultWidth
}

export default React.memo(function Sidebar() {
  const { t } = useTranslation()
  const [isPinned, setIsPinned] = useState(
    () => localStorage.getItem('sidebar-pinned') === 'true'
  )
  const [width, setWidth] = useState(storedWidth)
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const [isResizing, setIsResizing] = useState(false)
  const isTourActive = useIsTourActive(SIDEBAR_TOUR_ID)
  const [currentDMElement, setCurrentDMElement] = useState<DMQueueElement>()
  const [dmState, setDmState] = useState<DownloadManagerState>('idle')

  const navigate = useNavigate()
  const { pathname } = useLocation()

  // Only the icons take up space. The labels open over the page while the
  // sidebar is used with the mouse, the keyboard or a controller. Pinned, it
  // stays open next to the page.
  const isOpen =
    isPinned || isHovered || isFocused || isResizing || isTourActive

  const togglePin = () => {
    localStorage.setItem('sidebar-pinned', String(!isPinned))
    setIsPinned(!isPinned)
  }
  const pinLabel = isPinned
    ? t('sidebar.unpin', 'Unpin the sidebar')
    : t('sidebar.pin', 'Pin the sidebar open')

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
    <div
      className={classNames('SidebarRail', { pinned: isPinned })}
      style={{ '--sidebar-width': `${width}px` } as React.CSSProperties}
    >
      <aside
        className={classNames('Sidebar', isOpen ? 'open' : 'collapsed')}
        // The checks leave out the windows that open from here, like the changelog
        onMouseEnter={({ currentTarget }) =>
          setIsHovered(currentTarget.matches(':hover'))
        }
        onMouseLeave={() => setIsHovered(false)}
        onFocus={({ target, currentTarget }) => {
          // Not after a click, or it would stay open
          const isInside = currentTarget.contains(target)
          if (isInside && target.matches(':focus-visible')) setIsFocused(true)
        }}
        onBlur={({ currentTarget, relatedTarget }) => {
          if (!currentTarget.contains(relatedTarget)) setIsFocused(false)
        }}
      >
        <div className="Sidebar__brand" data-tour="sidebar-brand">
          <HeroicIcon className="heroicIcon" />
          {isOpen && (
            <button
              type="button"
              className="Sidebar__pin"
              onClick={togglePin}
              title={pinLabel}
              aria-label={pinLabel}
              aria-pressed={isPinned}
            >
              <Icon glyph={isPinned ? PinOff : Pin} />
            </button>
          )}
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
