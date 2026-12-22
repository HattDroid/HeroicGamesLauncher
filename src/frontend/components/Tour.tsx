import { Steps, StepsProps } from 'intro.js-react'
import { CircleHelp } from 'lucide-react'
import { Icon, Tooltip } from 'frontend/components/UI/basics'
import type { TFunction } from 'i18next'
import React, { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { useTour } from '../state/TourContext'
import ContextProvider from 'frontend/state/ContextProvider'

export interface TourStep {
  intro: string
  element?: string
  position?: 'top' | 'bottom' | 'left' | 'right' | 'auto' | 'center'
  title?: string
}

interface TourProps {
  tourId: string
  steps: TourStep[]
  enabled?: boolean
  onComplete?: () => void
  onExit?: () => void
  options?: StepsProps['options']
}

export const Tour: React.FC<TourProps> = ({
  tourId,
  steps,
  enabled = false,
  onComplete,
  onExit,
  options
}) => {
  const { t } = useTranslation()
  const { isTourActive, endTour } = useTour()

  const isActive = enabled || isTourActive(tourId)

  const defaultOptions = {
    nextLabel: t('tour.next', 'Next'),
    prevLabel: t('tour.back', 'Back'),
    skipLabel: t('tour.skip', 'Skip'),
    doneLabel: t('tour.done', 'Done'),
    showStepNumbers: false,
    showBullets: false,
    showProgress: true,
    exitOnOverlayClick: true,
    disableInteraction: false,
    highlightClass: 'heroic-tour-highlight',
    tooltipClass: 'heroic-tour-tooltip',
    overlayOpacity: 0.7,
    scrollToElement: true,
    scrollPadding: 16
  }

  const handleComplete = () => {
    endTour(tourId, true)
    onComplete?.()
  }

  const handleExit = () => {
    endTour(tourId, false)
    onExit?.()
  }

  return (
    <Steps
      enabled={isActive}
      steps={steps}
      initialStep={0}
      onExit={handleExit}
      onComplete={handleComplete}
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      options={{
        ...defaultOptions,
        ...options
      }}
    />
  )
}

interface TourButtonProps {
  tourId: string
  label?: string
  className?: string
}

export const TourButton: React.FC<TourButtonProps> = ({
  tourId,
  label,
  className = ''
}) => {
  const { t } = useTranslation()
  const { startTour, resetTour, hasTourCompleted } = useTour()

  const handleStartTour = () => {
    if (hasTourCompleted(tourId)) {
      resetTour(tourId)
    }
    startTour(tourId)
  }

  const buttonLabel = label || t('tour.startTour', 'Start tour')

  return (
    <Tooltip content={buttonLabel} asChild>
      <button
        type="button"
        onClick={handleStartTour}
        className={`tour-button ${className}`}
        data-tour-button={tourId}
        aria-label={buttonLabel}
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
              'Your library is empty right now. Use Stores in the sidebar to sign in, use Add game to sideload anything you want, or restore a Heroic backup from Settings.'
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
            title: t('tour.library.gameCardTitle', 'Your game card'),
            position: 'auto'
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

export const LibraryTour: React.FC = () => {
  const { t } = useTranslation()
  const { isTourActive } = useTour()
  const { allGames } = useContext(ContextProvider)

  const hasGames = !!allGames.length

  const steps = buildLibraryTourSteps({
    t,
    hasGames,
    includeWelcome: true,
    includeEnd: true
  })

  return (
    <Tour
      tourId={LIBRARY_TOUR_ID}
      steps={steps}
      enabled={isTourActive(LIBRARY_TOUR_ID)}
    />
  )
}

export const SIDEBAR_TOUR_ID = 'sidebar-tour'

interface SidebarTourProps {
  isCollapsed?: boolean
}

export const SidebarTour: React.FC<SidebarTourProps> = ({ isCollapsed = false }) => {
  const { t } = useTranslation()
  const { isTourActive } = useTour()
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
        'Welcome to Heroic! This sidebar is your main navigation on every screen.'
      ),
      title: t('tour.sidebar.welcomeTitle', 'Welcome to Heroic'),
      position
    },
    {
      element: isCollapsed
        ? '[data-tour="sidebar-library"]'
        : '[data-tour="sidebar-general-label"]',
      intro: t(
        'tour.sidebar.general',
        'General is where you access your Library, game Stores (including login), Deals, Downloads, Accessibility and Heroic Settings, with Quit at the bottom.'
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

  return (
    <Tour
      tourId={SIDEBAR_TOUR_ID}
      steps={steps}
      enabled={isTourActive(SIDEBAR_TOUR_ID)}
    />
  )
}
