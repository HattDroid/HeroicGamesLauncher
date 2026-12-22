import React, { lazy, Suspense, useContext, useEffect } from 'react'

import './App.css'
import './components/index.scss'
import {
  createHashRouter,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation
} from 'react-router-dom'
import Sidebar from './components/UI/Sidebar'
import ContextProvider from './state/ContextProvider'
import { ControllerHints, Help, OfflineMessage } from './components/UI'
import DialogHandler from './components/UI/DialogHandler'
import WindowControls from './components/UI/WindowControls'
import classNames from 'classnames'
import LogFileUploadDialog from './components/UI/LogFileUploadDialog'
import UploadedLogFilesList from './screens/Settings/sections/LogSettings/UploadedLogFilesList'
import { useInstallGameModal } from './state/InstallGameModal'
import useGlobalState from './state/GlobalStateV2'
import StoreStatusWarning from './components/UI/StoreStatusWarning'
import { ConsoleComboListener } from './screens/ConsoleMode/hooks'
import AppErrorBoundary, {
  PageErrorBoundary
} from './components/UI/AppErrorBoundary'

const InstallModal = lazy(() =>
  import('./screens/Library/components/InstallModal').then((module) => ({
    default: module.InstallGameWrapper
  }))
)
const SettingsModal = lazy(() =>
  import('./screens/Settings/components/SettingsModal').then((module) => ({
    default: module.SettingsModalWrapper
  }))
)

// Their code is only loaded once one of them is opened
function LazyModals() {
  const isInstallOpen = useInstallGameModal((state) => state.isOpen)
  const { settingsModalProps } = useGlobalState.keys('settingsModalProps')

  return (
    <Suspense fallback={null}>
      {isInstallOpen && <InstallModal />}
      {settingsModalProps.isOpen && <SettingsModal />}
    </Suspense>
  )
}

function Root() {
  const {
    isRTL,
    isFullscreen,
    isFrameless,
    experimentalFeatures,
    help,
    disableAnimations
  } = useContext(ContextProvider)

  // On the root, to include the dialogs and menus
  useEffect(() => {
    document.documentElement.classList.toggle(
      'disableAnimations',
      disableAnimations
    )
  }, [disableAnimations])

  const hasNativeOverlayControls = navigator['windowControlsOverlay']?.visible
  const showOverlayControls = isFrameless && !hasNativeOverlayControls

  const isConsoleMode = useLocation().pathname.startsWith('/console')

  return (
    <div
      id="app"
      // focus target used by the gamepad handler when nothing else is focused
      tabIndex={-1}
      className={classNames('App', {
        isRTL,
        frameless: isFrameless,
        fullscreen: isFullscreen,
        consoleMode: isConsoleMode
      })}
      // disable dragging for all elements by default
      onDragStart={(e) => e.preventDefault()}
    >
      {isConsoleMode ? (
        <main className="content consoleContent">
          {/* dialogs and the on-screen keyboard must be reachable from the
              console UI too, e.g. launch-option pickers and errors */}
          <DialogHandler />
          <LazyModals />
          <StoreStatusWarning />
          <LogFileUploadDialog />
          <UploadedLogFilesList />
          <Outlet />
          <dialog className="simple-keyboard-wrapper">
            <div className="simple-keyboard"></div>
          </dialog>
        </main>
      ) : (
        <>
          <ConsoleComboListener />
          <OfflineMessage />
          <Sidebar />
          <main className="content">
            <DialogHandler />
            <LazyModals />
            <StoreStatusWarning />
            <LogFileUploadDialog />
            <UploadedLogFilesList />
            <Outlet />
          </main>
          <div className="controller">
            <ControllerHints />
            <dialog className="simple-keyboard-wrapper">
              <div className="simple-keyboard"></div>
            </dialog>
          </div>
          {showOverlayControls && <WindowControls />}
          {experimentalFeatures.enableHelp && <Help items={help.items} />}
        </>
      )}
    </div>
  )
}

function makeLazyFunc(
  importFile: () => Promise<Record<'default', React.ComponentType>>
) {
  return async () => {
    const component = await importFile()
    return { Component: component.default }
  }
}

const router = createHashRouter([
  {
    path: '/',
    element: <Root />,
    errorElement: <AppErrorBoundary />,
    children: [
      {
        // Pathless layout route: keeps ShellError for shell failures while
        // page errors render inside main.content and leave the shell usable.
        errorElement: <PageErrorBoundary />,
        children: [
          {
            index: true,
            lazy: makeLazyFunc(() => import('./screens/Library'))
          },
          {
            path: 'login',
            lazy: makeLazyFunc(() => import('./screens/Login'))
          },
          {
            path: 'store/:store',
            lazy: makeLazyFunc(() => import('./screens/WebView'))
          },
          {
            path: 'gamepage/:runner/:appName',
            lazy: makeLazyFunc(() => import('./screens/Game/GamePage'))
          },
          {
            path: 'store-page',
            lazy: makeLazyFunc(() => import('./screens/WebView'))
          },
          {
            path: 'discounts',
            lazy: makeLazyFunc(() => import('./screens/Discounts'))
          },
          {
            path: 'loginweb/:runner',
            lazy: makeLazyFunc(() => import('./screens/WebView'))
          },
          {
            path: 'settings/:type',
            lazy: makeLazyFunc(() => import('./screens/Settings'))
          },
          {
            path: 'wine-manager',
            lazy: makeLazyFunc(() => import('./screens/WineManager'))
          },
          {
            path: 'download-manager',
            lazy: makeLazyFunc(() => import('./screens/DownloadManager'))
          },
          {
            path: 'accessibility',
            lazy: makeLazyFunc(() => import('./screens/Accessibility'))
          },
          {
            path: 'console',
            lazy: makeLazyFunc(() => import('./screens/ConsoleMode'))
          },
          {
            path: '*',
            element: <Navigate replace to="/" />
          }
        ]
      }
    ]
  }
])

export default function App() {
  return <RouterProvider router={router} />
}
