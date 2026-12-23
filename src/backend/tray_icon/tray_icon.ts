import { app, BrowserWindow, Menu, nativeImage, Tray } from 'electron'
import i18next from 'i18next'
import { addListener } from 'backend/ipc'
import { RecentGame } from 'common/types'
import { logInfo, LogPrefix } from 'backend/logger'
import { handleProtocol } from '../protocol'
import {
  getRecentGames,
  maxRecentGames,
  visibleRecentGames
} from '../recent_games/recent_games'
import { handleExit, showAboutWindow } from '../utils'
import { GlobalConfig } from '../config'
import { backendEvents } from '../backend_events'
import { join } from 'node:path'
import { isMac } from 'backend/constants/environment'
import { fixAsarPath, publicDir } from 'backend/constants/paths'

const iconDark = fixAsarPath(join(publicDir, 'icon-dark.png'))
const iconLight = fixAsarPath(join(publicDir, 'icon-light.png'))

export const initTrayIcon = async (mainWindow: BrowserWindow) => {
  const { noTrayIcon } = GlobalConfig.get().getSettings()
  if (noTrayIcon) return null

  // create icon
  const appIcon = new Tray(getIcon(process.platform))

  // helper function to set/update the context menu and on macOS the dock menu
  const loadContextMenu = async (recentGames?: RecentGame[]) => {
    recentGames ??= await getRecentGames()
    recentGames = visibleRecentGames(recentGames).slice(
      0,
      await maxRecentGames()
    )
    const newContextMenu = contextMenu(mainWindow, recentGames)
    appIcon.setContextMenu(newContextMenu)
    if (isMac) app.dock?.setMenu(newContextMenu)
  }
  await loadContextMenu()

  appIcon.setToolTip('Zero')

  // event listeners
  appIcon.on('click', () => {
    const { exitToTray } = GlobalConfig.get().getSettings()

    if (exitToTray && mainWindow.isVisible()) {
      mainWindow.hide()
    } else {
      mainWindow.show()
    }
  })

  backendEvents.on('languageChanged', () => void loadContextMenu())

  addListener('changeTrayColor', () => {
    logInfo('Changing Tray icon Color...', LogPrefix.Backend)
    setTimeout(async () => {
      appIcon.setImage(getIcon(process.platform))
      await loadContextMenu()
    }, 500)
  })

  backendEvents.on(
    'recentGamesChanged',
    (recentGames: RecentGame[]) => void loadContextMenu(recentGames)
  )

  return appIcon
}

// get the icon path based on platform and settings
const getIcon = (platform = process.platform) => {
  const { darkTrayIcon } = GlobalConfig.get().getSettings()
  const size = platform === 'darwin' ? 20 : 32

  return nativeImage
    .createFromPath(darkTrayIcon ? iconDark : iconLight)
    .resize({ width: size, height: size })
}

// generate the context menu
const contextMenu = (
  mainWindow: BrowserWindow,
  recentGames: RecentGame[],
  platform = process.platform
) => {
  const recentsMenu = recentGames.map(({ appName, title, runner }) => ({
    click: () =>
      handleProtocol([
        `heroic://launch?appName=${appName}&runner=${runner ?? ''}`
      ]),
    label: title
  }))

  return Menu.buildFromTemplate([
    ...recentsMenu,
    { type: 'separator' },
    {
      click: () => mainWindow.show(),
      label: i18next.t('tray.show')
    },
    {
      click: () => showAboutWindow(),
      label: i18next.t('tray.about')
    },
    {
      accelerator: platform === 'darwin' ? 'Cmd+R' : 'Ctrl+R',
      click: () => mainWindow.reload(),
      label: i18next.t('tray.reload')
    },
    {
      label: 'Debug',
      accelerator: platform === 'darwin' ? 'Alt+Cmd+I' : 'Ctrl+Shift+I',
      click: () => mainWindow.webContents.openDevTools()
    },
    {
      click: () => void handleExit(),
      label: i18next.t('tray.quit'),
      accelerator: platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q'
    }
  ])
}

// Exported only for testing purpose
export const testingExportsTrayIcon = {
  contextMenu,
  getIcon
}
