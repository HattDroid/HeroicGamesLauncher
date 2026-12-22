import i18next from 'i18next'
import { t } from 'i18next'
import * as SteamGridDB from './steamgrid/utils'
import {
  encryptApiKey,
  decryptApiKey,
  isEncryptedValue
} from './steamgrid/utils'
import path from 'path'
import sanitizeHtml from 'sanitize-html'
import { backendEvents } from 'backend/backend_events'
import { addHandler, addListener, sendFrontendMessage } from 'backend/ipc'
import { downloadAntiCheatData, gameAnticheatInfo } from './anticheat/utils'
import {
  isMac,
  isWindows,
  isIntelMac,
  isLinuxArm
} from 'backend/constants/environment'
import { logDebug, LogPrefix, logError, logInfo } from 'backend/logger'
import { downloadFileIfNeeded, getKnownFixesFor } from './known_fixes/utils'
import { removeRecentGame } from './recent_games/recent_games'
import { getWikiGameInfo } from './wiki_game_info/wiki_game_info'
import {
  getGame,
  execAsync,
  sendGameStatusUpdate,
  showItemInFolder
} from 'backend/utils'
import { existsSync } from 'graceful-fs'
import {
  addNonSteamGame,
  isAddedToSteam,
  removeNonSteamGame
} from './shortcuts/nonesteamgame/nonesteamgame'
import { shortcutFiles } from './shortcuts/shortcuts/shortcuts'
import { notify } from 'backend/dialog/dialog'
import { GlobalConfig } from 'backend/config'
import { libraryManagerMap } from 'backend/storeManagers'
import { Winetricks, runWineCommandOnGame } from './tools'
import {
  addToQueue,
  cancelCurrentDownload,
  cancelQueuedDownload,
  getQueueInformation,
  moveQueueItem,
  pauseCurrentDownload,
  removeFromQueue,
  resumeCurrentDownload
} from './downloadmanager/downloadqueue'
import type { DMQueueElement, WineManagerStatus } from 'common/types'
import { clipboard } from 'electron'
import { callAbortController } from './utils/aborthandler/aborthandler'
import {
  getGogdlVersion,
  getLegendaryVersion,
  getNileVersion,
  getAureliaVersion
} from './utils/helperBinaries'
import { hasExecutable } from './utils/os/path'
import { formatSystemInfo, getSystemInfo } from './utils/systeminfo'
import { loadProtonShortcutsEntries } from './utils/proton_shortcuts'
import { getLogFilePath } from './logger/paths'
import {
  uploadLogFile,
  deleteUploadedLogFile,
  getUploadedLogFiles
} from './logger/uploader'
import { readLastBytes } from 'backend/utils/filesystem'
import { decodeUTF8 } from 'backend/utils/strings'
import {
  installWineVersion,
  removeWineVersion,
  updateWineListsIfOutdated,
  updateWineVersionInfos
} from './wine/manager/utils'
import { download, isInstalled } from './wine/runtimes/runtimes'
import {
  getStatus,
  getLatestVersion,
  updateInfo,
  install,
  remove,
  enable,
  disable,
  isEnabled
} from './storeManagers/legendary/eos_overlay/eos_overlay'

// we use the game's `namespace` value here, it's the value that can be easily fetch by AreWeAnticheatYet
addHandler('getAnticheatInfo', async (e, appNamespace) =>
  gameAnticheatInfo(appNamespace)
)

backendEvents.on('releasesInfoReady', (releasesInfo) => {
  if (isWindows) return

  logDebug('Releases info ready, checking anticheat data', LogPrefix.Backend)
  void downloadAntiCheatData(
    isMac
      ? releasesInfo.anticheatFiles.shaMac
      : releasesInfo.anticheatFiles.shaLinux
  )
})

addHandler('getKnownFixes', (e, appName, runner) =>
  getKnownFixesFor(appName, runner)
)

backendEvents.on('releasesInfoReady', (releasesInfo) => {
  logDebug('Releases info ready, checking known fixes data', LogPrefix.Backend)
  void downloadFileIfNeeded(releasesInfo.knownFixesSha)
})

addHandler('removeRecent', async (_event, appName) => removeRecentGame(appName))

addHandler('getWikiGameInfo', async (e, title, appName, runner) =>
  getWikiGameInfo(getGame(appName, runner))
)

addListener('addShortcut', async (event, appName, runner, fromMenu) => {
  getGame(appName, runner).addShortcuts(fromMenu)

  const body = i18next.t(
    'box.shortcuts.message',
    'Shortcuts were created on Desktop and Start Menu'
  )

  const bodyMac = i18next.t(
    'box.shortcuts.message-mac',
    'Shortcuts were created on the applications folder'
  )

  notify({
    body: isMac ? bodyMac : body,
    title: i18next.t('box.shortcuts.title', 'Shortcuts')
  })
})

addHandler('shortcutsExists', (event, appName, runner) => {
  const { title } = getGame(appName, runner).getGameInfo()

  const [desktopFile, menuFile] = shortcutFiles(title)

  return existsSync(desktopFile ?? '') || existsSync(menuFile ?? '')
})

addListener('removeShortcut', async (event, appName, runner) => {
  getGame(appName, runner).removeShortcuts()

  const body = i18next.t(
    'box.shortcuts.message-remove',
    'Shortcuts were removed from Desktop and Start Menu'
  )

  const bodyMac = i18next.t(
    'box.shortcuts.message-remove-mac',
    'Shortcuts were removed from the applications folder'
  )

  notify({
    body: isMac ? bodyMac : body,
    title: i18next.t('box.shortcuts.title', 'Shortcuts Removed')
  })
})

addHandler('addToSteam', async (event, appName, runner) => {
  const game = getGame(appName, runner)
  return addNonSteamGame(game)
})

addHandler('removeFromSteam', async (event, appName, runner) => {
  const game = getGame(appName, runner)
  return removeNonSteamGame(game)
})

addHandler('isAddedToSteam', async (event, appName, runner) => {
  const game = getGame(appName, runner)
  return isAddedToSteam(game)
})

function readStoredApiKey(): string {
  const stored: string = GlobalConfig.get().getSettings().steamGridDbApiKey
  return stored ?? ''
}

function getDecryptedApiKey(): string {
  const stored = readStoredApiKey()
  if (!stored) return ''

  // Migrate legacy plaintext values on first read.
  if (!isEncryptedValue(stored)) {
    const reEncrypted = encryptApiKey(stored)
    if (isEncryptedValue(reEncrypted)) {
      GlobalConfig.get().setSetting('steamGridDbApiKey', reEncrypted)
    }
    return stored
  }

  return decryptApiKey(stored)
}

addHandler('steamgriddb.hasApiKey', () => !!readStoredApiKey())

addHandler('steamgriddb.setApiKey', (event, key) => {
  const trimmed = key.trim()
  const stored = trimmed ? encryptApiKey(trimmed) : ''
  GlobalConfig.get().setSetting('steamGridDbApiKey', stored)
})

addHandler('steamgriddb.searchGame', async (event, query) => {
  const apiKey = getDecryptedApiKey()
  if (!apiKey) {
    return []
  }

  try {
    const results = await SteamGridDB.searchGame(apiKey, query)
    return results.map((game) => ({
      id: game.id,
      name: game.name
    }))
  } catch (error) {
    logError(['SteamGridDB search failed:', error], LogPrefix.Backend)
    throw error
  }
})

addHandler('steamgriddb.getGrids', async (event, args) => {
  const apiKey = getDecryptedApiKey()
  if (!apiKey) {
    return []
  }

  try {
    const results = await SteamGridDB.getGrids(apiKey, {
      gameId: args.gameId,
      dimensions: args.dimensions,
      styles: args.styles
    })
    return results.map((grid) => ({
      id: grid.id,
      url: grid.url,
      thumb: grid.thumb
    }))
  } catch (error) {
    logError([`SteamGridDB getGrids failed:`, error], LogPrefix.Backend)
    throw error
  }
})

addHandler('steamgriddb.getHeroes', async (event, args) => {
  const apiKey = getDecryptedApiKey()
  if (!apiKey) {
    return []
  }

  try {
    const results = await SteamGridDB.getHeroes(apiKey, {
      gameId: args.gameId,
      dimensions: args.dimensions,
      styles: args.styles
    })
    return results.map((grid) => ({
      id: grid.id,
      url: grid.url,
      thumb: grid.thumb
    }))
  } catch (error) {
    logError([`SteamGridDB getHeroes failed:`, error], LogPrefix.Backend)
    throw error
  }
})

addHandler(
  'runWineCommandForGame',
  async (event, { appName, commandParts, runner }) => {
    if (isWindows) {
      return execAsync(commandParts.join(' '))
    }

    // FIXME: Why are we using `runinprefix` here?
    return runWineCommandOnGame(runner, appName, {
      commandParts,
      wait: false,
      protonVerb: 'runinprefix'
    })
  }
)

// Calls WineCFG or Winetricks. If is WineCFG, use the same binary as wine to launch it to dont update the prefix
addHandler('callTool', async (event, { tool, exe, appName, runner }) => {
  const gameSettings = await libraryManagerMap[runner]
    .getGame(appName)
    .getSettings()

  switch (tool) {
    case 'winetricks':
      await Winetricks.run(runner, appName)
      break
    case 'winecfg':
      await runWineCommandOnGame(runner, appName, {
        gameSettings,
        commandParts: ['winecfg'],
        wait: false
      })
      break
    case 'runExe':
      if (exe) {
        const workingDir = path.parse(exe).dir
        await runWineCommandOnGame(runner, appName, {
          gameSettings,
          commandParts: [exe],
          wait: false,
          startFolder: workingDir
        })
      }
      break
  }
  if (runner === 'gog') {
    // Check if game was modified by offline installer / wine uninstaller
    await libraryManagerMap['gog'].checkForOfflineInstallerChanges(appName)
    const maybeNewGameInfo = libraryManagerMap['gog'].getGameInfo(appName)
    if (maybeNewGameInfo)
      sendFrontendMessage('pushGameToLibrary', maybeNewGameInfo)
  }

  sendGameStatusUpdate({ appName, runner, status: 'done' })
})

addListener('winetricksInstall', async (event, runner, appName, component) =>
  Winetricks.install(runner, appName, component)
)

addHandler('winetricksAvailable', async (event, runner, appName) => {
  try {
    return await Winetricks.listAvailable(runner, appName)
  } catch {
    return []
  }
})

addHandler('winetricksInstalled', async (event, runner, appName) => {
  const game = getGame(appName, runner)
  return Winetricks.listInstalled(game)
})

addHandler('install', async (_e, args) => {
  const dmQueueElement: DMQueueElement = {
    params: args,
    type: 'install',
    addToQueueTime: Date.now(),
    endTime: 0,
    startTime: 0
  }

  await addToQueue(dmQueueElement, { userStarted: true })

  // Add Dlcs to the queue
  if (
    Array.isArray(args.installDlcs) &&
    args.installDlcs.length > 0 &&
    args.runner === 'legendary'
  ) {
    for (const dlc of args.installDlcs) {
      const dlcQueueElement: DMQueueElement = {
        params: {
          ...args,
          appName: dlc
        },
        type: 'install',
        addToQueueTime: Date.now(),
        endTime: 0,
        startTime: 0
      }
      await addToQueue(dlcQueueElement)
    }
  }
})

addHandler('updateGame', async (_e, args) => {
  const {
    gameInfo: {
      install: { platform, install_path }
    }
  } = args

  const dmQueueElement: DMQueueElement = {
    params: { ...args, path: install_path!, platformToInstall: platform! },
    type: 'update',
    addToQueueTime: Date.now(),
    endTime: 0,
    startTime: 0
  }

  await addToQueue(dmQueueElement, { userStarted: true })
})

addListener('removeFromDMQueue', (e, appName) => removeFromQueue(appName))
addListener('reorderDMQueueItem', (e, appName, targetAppName, place) =>
  moveQueueItem(appName, targetAppName, place)
)
addListener('resumeCurrentDownload', () => void resumeCurrentDownload())
addListener('pauseCurrentDownload', () => pauseCurrentDownload())
addListener('cancelDownload', (e, removeDownloaded) =>
  cancelCurrentDownload({ removeDownloaded })
)
addListener('cancelQueuedDownload', (e, appName, removeDownloaded) =>
  cancelQueuedDownload(appName, removeDownloaded)
)
addHandler('getDMQueueInformation', getQueueInformation)

addListener('abort', (event, id) => {
  callAbortController(id)
})
addHandler('getLegendaryVersion', getLegendaryVersion)
addHandler('getGogdlVersion', getGogdlVersion)
addHandler('getNileVersion', getNileVersion)
addHandler('getAureliaVersion', getAureliaVersion)
addHandler('getSystemInfo', async (e, cache) => getSystemInfo(cache))
addListener('copySystemInfoToClipboard', async () => {
  const info = await getSystemInfo()
  const formatted = await formatSystemInfo(info)
  await clipboard.writeText(formatted)
})
addHandler('hasExecutable', async (event, executable) => {
  return hasExecutable(executable)
})

addHandler('isIntelMac', () => {
  return isIntelMac
})

addHandler('isLinuxArm', () => {
  return isLinuxArm
})

addHandler('getProtonShortcuts', (e, prefix) =>
  loadProtonShortcutsEntries(prefix)
)

addHandler('sanitizeHtml', (_e, input, options) =>
  sanitizeHtml(
    input,
    options ?? {
      disallowedTagsMode: 'discard'
    }
  )
)

addListener('logInfo', (e, message) => logInfo(message, LogPrefix.Frontend))
addListener('logError', (e, message) => logError(message, LogPrefix.Frontend))

addHandler('getLogContent', async (event, appNameOrRunner) => {
  const logPath = getLogFilePath(appNameOrRunner)
  const MAX_LOG_BYTES = 1024 * 1024 // 1 MB
  if (existsSync(logPath)) {
    const buffer = await readLastBytes(logPath, MAX_LOG_BYTES)
    return decodeUTF8(buffer)
  }
  return ''
})

addListener('showLogFileInFolder', (e, args) =>
  showItemInFolder(getLogFilePath(args))
)

addHandler('uploadLogFile', async (e, name, args) => uploadLogFile(name, args))
addHandler('deleteUploadedLogFile', async (e, url) =>
  deleteUploadedLogFile(url)
)
addHandler('getUploadedLogFiles', async () => getUploadedLogFiles())

addHandler('installWineVersion', async (e, release) => {
  const onProgress = (state: WineManagerStatus) => {
    sendFrontendMessage('progressOfWineManager', release.version, state)
  }

  notify({ title: release.version, body: t('notify.install.startInstall') })
  onProgress({
    status: 'downloading',
    percentage: 0,
    avgSpeed: 0,
    eta: '00:00:00'
  })

  const result = await installWineVersion(release, onProgress)

  let notifyBody: string | null = null
  switch (result) {
    case 'error':
      notifyBody = t('notify.install.error')
      break
    case 'abort':
      notifyBody = t('notify.install.canceled')
      break
    case 'success':
      notifyBody = t('notify.install.finished')
  }
  if (notifyBody) notify({ title: release.version, body: notifyBody })
  onProgress({
    status: 'idle'
  })
})

addHandler('refreshWineVersionInfo', async (e, fetch?) => {
  try {
    await updateWineVersionInfos(fetch)
    return
  } catch (error) {
    logError(error, LogPrefix.WineDownloader)
    return
  }
})

addHandler('removeWineVersion', async (e, release) => {
  const result = await removeWineVersion(release)
  if (result) notify({ title: release.version, body: t('notify.uninstalled') })
})

backendEvents.on('releasesInfoReady', (releasesInfo) => {
  if (isWindows) return

  logDebug('Releases info ready, checking wine releases', LogPrefix.Backend)
  void updateWineListsIfOutdated(releasesInfo)
})

addHandler('downloadRuntime', async (e, runtime_name) => download(runtime_name))

addHandler('isRuntimeInstalled', async (e, runtime_name) =>
  isInstalled(runtime_name)
)

addHandler('getEosOverlayStatus', getStatus)
addHandler('getLatestEosOverlayVersion', getLatestVersion)
addHandler('updateEosOverlayInfo', updateInfo)
addHandler('installEosOverlay', install)
addHandler('removeEosOverlay', remove)
addHandler('enableEosOverlay', async (e, appName) => enable(appName))
addHandler('disableEosOverlay', async (e, appName) => disable(appName))
addHandler('isEosOverlayEnabled', async (e, appName?) => isEnabled(appName))
