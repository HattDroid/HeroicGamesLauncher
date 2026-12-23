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
import { dirname, join } from 'node:path'
import { appId, isMac, isWindows } from 'backend/constants/environment'
import { zeroExe } from 'backend/constants/portable'
import { fixAsarPath, publicDir } from 'backend/constants/paths'

/** The path of an icon, in the logo picked in the settings */
const iconPath = (kind = '') => {
  const { logo } = GlobalConfig.get().getSettings()
  const shape = logo === 'clean' || logo === 'cut' ? `-${logo}` : ''
  const name = `icon${shape}${kind}.png`
  return fixAsarPath(join(publicDir, name))
}

export const setWindowIcon = (mainWindow: BrowserWindow) => {
  if (!isWindows) return mainWindow.setIcon(iconPath())

  const { logo = 'worn', iconColors = 'red-on-black' } =
    GlobalConfig.get().getSettings()
  const folder = app.isPackaged ? dirname(app.getPath('exe')) : publicDir
  const icon = join(folder, 'icons', `${logo}-${iconColors}.ico`)
  mainWindow.setIcon(icon)
  // What Windows uses when Zero gets pinned to the taskbar
  mainWindow.setAppDetails({
    appId,
    appIconPath: icon,
    appIconIndex: 0,
    relaunchCommand: `"${zeroExe()}"`,
    relaunchDisplayName: 'Zero'
  })
}

export const initTrayIcon = (mainWindow: BrowserWindow) => {
  // Also without a tray icon, the window has the same logo
  addListener('changeTrayColor', () => {
    setTimeout(() => setWindowIcon(mainWindow), 500)
  })

  const { noTrayIcon } = GlobalConfig.get().getSettings()
  if (noTrayIcon) return null

  // create icon
  const appIcon = new Tray(getIcon(process.platform))

  // helper function to set/update the context menu and on macOS the dock menu
  const loadContextMenu = (recentGames = getRecentGames()) => {
    const newContextMenu = contextMenu(
      mainWindow,
      visibleRecentGames(recentGames).slice(0, maxRecentGames())
    )
    appIcon.setContextMenu(newContextMenu)
    if (isMac) app.dock?.setMenu(newContextMenu)
  }
  loadContextMenu()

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

  backendEvents.on('languageChanged', () => loadContextMenu())

  addListener('changeTrayColor', () => {
    logInfo('Changing Tray icon Color...', LogPrefix.Backend)
    setTimeout(() => {
      appIcon.setImage(getIcon(process.platform))
      loadContextMenu()
    }, 500)
  })

  backendEvents.on('recentGamesChanged', loadContextMenu)

  return appIcon
}

// get the icon path based on platform and settings
const getIcon = (platform = process.platform) => {
  const { darkTrayIcon } = GlobalConfig.get().getSettings()
  const size = platform === 'darwin' ? 20 : 32

  return nativeImage
    .createFromPath(iconPath(darkTrayIcon ? '-dark' : '-light'))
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
