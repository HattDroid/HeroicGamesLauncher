import { create } from 'zustand'
import { CircleHelp } from 'lucide-react'
import { Icon, Tooltip } from 'frontend/components/UI/basics'
import Button from 'frontend/components/UI/Button'
import type { TFunction } from 'i18next'
import React, {
  CSSProperties,
  KeyboardEvent,
  useContext,
  useLayoutEffect,
  useState
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import ContextProvider from 'frontend/state/ContextProvider'

const useActiveTour = create<{ id?: string }>(() => ({}))

export const useIsTourActive = (tourId: string) =>
  useActiveTour(({ id }) => id === tourId)

export interface TourStep {
  intro: string
  /** Selector of the element to point at, the middle of the window without */
  element?: string
  position?: 'top' | 'bottom' | 'left' | 'right'
  title: string
}

function Tour({ steps }: { steps: TourStep[] }) {
  const { t } = useTranslation()
  const [index, setIndex] = useState(0)
  const [isAnchored, setIsAnchored] = useState(false)
  const { intro, title, element, position = 'bottom' } = steps[index]
  const isLast = index === steps.length - 1

  // The browser keeps the box next to the element, see .Tour in the styles
  useLayoutEffect(() => {
    const target = element && document.querySelector<HTMLElement>(element)
    setIsAnchored(!!target)
    if (!target) return
    target.style.setProperty('anchor-name', '--tour')
    target.scrollIntoView({ block: 'nearest' })
    return () => {
      target.style.removeProperty('anchor-name')
    }
  }, [element])

  const close = () => useActiveTour.setState({ id: undefined })
  const next = () => (isLast ? close() : setIndex(index + 1))
  const back = () => setIndex(Math.max(0, index - 1))

  const onKeyDown = (event: KeyboardEvent) => {
    const action = { Escape: close, ArrowRight: next, ArrowLeft: back }[
      event.key
    ]
    if (!action) return
    event.stopPropagation()
    action()
  }

  return createPortal(
    <div
      className={isAnchored ? 'Tour Tour--anchored' : 'Tour'}
      onKeyDown={onKeyDown}
    >
      <div className="Tour__backdrop" onClick={close} />
      <div className="Tour__highlight" />
      <div
        role="dialog"
        aria-label={title}
        className="Tour__box"
        style={{ '--tour-area': position } as CSSProperties}
      >
        <div className="Tour__title">
          {title}
          <Button variant="ghost" size="sm" onClick={close}>
            {t('tour.skip', 'Skip')}
          </Button>
        </div>
        <p>{intro}</p>
        <div className="Tour__buttons">
          <Button
            variant="secondary"
            size="sm"
            onClick={back}
            disabled={index === 0}
          >
            {t('tour.back', 'Back')}
          </Button>
          <span>
            {index + 1} / {steps.length}
          </span>
          <Button size="sm" onClick={next} autoFocus>
            {isLast ? t('tour.done', 'Done') : t('tour.next', 'Next')}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  )
}

interface TourButtonProps {
  tourId: string
  className?: string
}

export const TourButton: React.FC<TourButtonProps> = ({
  tourId,
  className = ''
}) => {
  const { t } = useTranslation()
  const label = t('tour.startTour', 'Start tour')

  return (
    <Tooltip content={label} asChild>
      <button
        type="button"
        onClick={() => useActiveTour.setState({ id: tourId })}
        className={`tour-button ${className}`}
        data-tour-button={tourId}
        aria-label={label}
      >
        <Icon glyph={CircleHelp} size="lg" />
      </button>
    </Tooltip>
  )
}

interface LibraryTourStepsOptions {
  t: TFunction<'translation'>
  hasGames: boolean
  includeWelcome?: boolean
  includeEnd?: boolean
}

export function buildLibraryTourSteps({
  t,
  hasGames,
  includeWelcome = false,
  includeEnd = false
}: LibraryTourStepsOptions): TourStep[] {
  return [
    ...(includeWelcome
      ? [
          {
            intro: t(
              'tour.library.welcome.intro',
              'Your library brings every connected store together. Here are the controls you will use the most.'
            ),
            title: t('tour.library.welcomeTitle', 'Your library')
          } satisfies TourStep
        ]
      : []),
    ...(hasGames
      ? ([
          {
            element: '[data-tour="library-search"]',
            intro: t(
              'tour.library.search',
              'Search filters the library as you type and suggests games by name. Press / anywhere in the library to focus the field and Esc to leave it.'
            ),
            title: t('tour.library.searchTitle', 'Search'),
            position: 'bottom'
          },
          {
            element: '[data-tour="library-filter-controls"]',
            intro: t(
              'tour.library.filterControls',
              'Categories and Filters live here. Categories use checkboxes and show how many are selected; Filters cover stores, platforms and display options and show how many are active.'
            ),
            title: t(
              'tour.library.filterControlsTitle',
              'Categories and filters'
            ),
            position: 'bottom'
          },
          {
            element: '[data-tour="library-actions"]',
            intro: t(
              'tour.library.actions',
              'This pill switches between grid and list, sorts A to Z, groups installed games first, toggles the alphabet bar, refreshes your library and replays this tour.'
            ),
            title: t('tour.library.actionsTitle', 'Library actions'),
            position: 'bottom'
          }
        ] satisfies TourStep[])
      : [
          {
            intro: t(
              'tour.library.empty',
              'Your library is empty right now. Use Stores in the sidebar to sign in, use Add game to sideload anything you want, or restore a Zero backup from Settings.'
            ),
            title: t('tour.library.emptyTitle', 'Let us fill this up')
          } satisfies TourStep
        ]),
    {
      element: '[data-tour="library-section-actions"]',
      intro: t(
        'tour.library.sectionActions',
        'Console mode opens the fullscreen controller interface, and Add game opens the wizard to sideload an app, executable, script or web URL.'
      ),
      title: t('tour.library.sectionActionsTitle', 'Console mode and Add game'),
      position: 'bottom'
    },
    ...(hasGames
      ? [
          {
            element: '[data-tour="library-game-card"]',
            intro: t(
              'tour.library.gameCard',
              'Click a card to open the game page, where you can install, play and adjust settings. Right-click it for a quick menu with install, edit, favorite, hide and more.'
            ),
            title: t('tour.library.gameCardTitle', 'Your game card')
          } satisfies TourStep
        ]
      : []),
    ...(includeEnd
      ? [
          {
            intro: t(
              'tour.library.end.intro',
              "That's it! Your library is ready — enjoy your games!"
            ),
            title: t('tour.library.endTitle', 'Have fun!')
          } satisfies TourStep
        ]
      : [])
  ]
}

export const LIBRARY_TOUR_ID = 'library-tour'

function LibrarySteps() {
  const { t } = useTranslation()
  const { allGames } = useContext(ContextProvider)

  const hasGames = !!allGames.length

  const steps = buildLibraryTourSteps({
    t,
    hasGames,
    includeWelcome: true,
    includeEnd: true
  })

  return <Tour steps={steps} />
}

export const LibraryTour = () =>
  useIsTourActive(LIBRARY_TOUR_ID) ? <LibrarySteps /> : null

export const SIDEBAR_TOUR_ID = 'sidebar-tour'

interface SidebarTourProps {
  isCollapsed: boolean
}

function SidebarSteps({ isCollapsed }: SidebarTourProps) {
  const { t } = useTranslation()
  const location = useLocation()
  const { allGames, isRTL } = useContext(ContextProvider)

  const position = isRTL ? 'left' : 'right'
  const isLibrary = location.pathname === '/'
  const hasGames = !!allGames.length

  const steps: TourStep[] = [
    {
      element: '[data-tour="sidebar-brand"]',
      intro: t(
        'tour.sidebar.welcome.intro',
        'Welcome to Zero! This sidebar is your main navigation on every screen.'
      ),
      title: t('tour.sidebar.welcomeTitle', 'Welcome to Zero'),
      position
    },
    {
      element: isCollapsed
        ? '[data-tour="sidebar-library"]'
        : '[data-tour="sidebar-general-label"]',
      intro: t(
        'tour.sidebar.general',
        'General is where you access your Library, game Stores (including login), Deals, Downloads, Accessibility and Zero Settings, with Quit at the bottom.'
      ),
      title: t('tour.sidebar.generalTitle', 'General'),
      position
    },
    ...(isLibrary ? buildLibraryTourSteps({ t, hasGames }) : []),
    {
      element: '[data-tour="sidebar-version"]',
      intro: t(
        'tour.sidebar.version',
        'Click the version to read the changelog; the question-mark button beside it replays this tour.'
      ),
      title: t('tour.sidebar.versionTitle', 'Version and help'),
      position
    }
  ]

  return <Tour steps={steps} />
}

export const SidebarTour = (props: SidebarTourProps) =>
  useIsTourActive(SIDEBAR_TOUR_ID) ? <SidebarSteps {...props} /> : null
