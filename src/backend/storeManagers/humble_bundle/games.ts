import LogWriter from 'backend/logger/log_writer'
import {
  CloudSyncResult,
  ExecResult,
  ExtraInfo,
  GameInfo,
  GameSettings,
  GameStatus,
  InstallArgs,
  InstallPlatform,
  LaunchOption
} from 'common/types'
import { Game, InstallResult, RemoveArgs } from 'common/types/game_manager'
import {
  HumbleInstalledInfo,
  HumbleInstallPlatform
} from 'common/types/humble_bundle'
import { existsSync, mkdirSync, rmSync } from 'graceful-fs'
import { basename, dirname, join } from 'path'
import { isLinux, isMac, isWindows } from 'backend/constants/environment'
import {
  calculateEta,
  killPattern,
  sendGameStatusUpdate,
  sendProgressUpdate,
  shutdownWine
} from 'backend/utils'
import {
  callAbortController,
  createAbortController,
  deleteAbortController
} from 'backend/utils/aborthandler/aborthandler'
import {
  addShortcuts as addShortcutsUtil,
  removeShortcuts as removeShortcutsUtil
} from '../../shortcuts/shortcuts/shortcuts'
import {
  removeNonSteamGame
} from 'backend/shortcuts/nonesteamgame/nonesteamgame'
import { removeRecentGame } from 'backend/recent_games/recent_games'
import { removePrefix } from 'backend/utils/uninstaller'
import { sendFrontendMessage } from 'backend/ipc'
import { showDialogBoxModalAuto } from 'backend/dialog/dialog'
import { t } from 'i18next'
import { logError, logInfo, LogPrefix, logWarning } from 'backend/logger'
import {
  getAppSettings,
  launchGame,
  missingGameInfo,
  moveGameFiles
} from '../storeManagerCommon/games'
import {
  getSteamScreenshotsByTitle
} from '../storeManagerCommon/steam_storefront'
import { cleanDownloadDir, downloadToFile, runInstaller } from './installers'
import { findGameExecutable, isThirtyTwoBitOnlyMachO } from './executable'
import { fetchSignedUrls } from './api'
import {
  changeInstallPath,
  getDownloadForApp,
  getGameInfo,
  getInstalled,
  getLibraryItem,
  logMissingItem,
  persistInstalled,
  removeInstalled,
  toHumblePlatform,
  updateLibraryEntry
} from './library_state'

const sendStatus = (
  appName: string,
  status: GameStatus['status'],
  folder?: string
) =>
  sendGameStatusUpdate({
    appName,
    runner: 'humble-bundle',
    status,
    ...(folder && { folder })
  })

/** Stores the install and shows it in the library */
function saveInstall(
  appName: string,
  itemId: string,
  install: Pick<HumbleInstalledInfo, 'install_path' | 'platform' | 'executable'>,
  download: ReturnType<typeof getDownloadForApp>
) {
  const md5 = download?.struct.md5 ?? ''
  persistInstalled({
    app_name: appName,
    item_id: itemId,
    ...install,
    md5,
    version: md5.slice(0, 8),
    install_size: download?.struct.fileSize ?? 0
  })
  updateLibraryEntry(appName)
  sendFrontendMessage('refreshLibrary')
}

function showLaunchAborted(log: string, message: string) {
  logError(log, LogPrefix.HumbleBundle)
  showDialogBoxModalAuto({
    title: t('box.error.launchAborted', 'Launch aborted'),
    message,
    type: 'ERROR'
  })
  return false
}

async function resolveSignedUrl(
  itemId: string,
  downloadKey: string,
  relativeUrl: string
): Promise<string | undefined> {
  return Object.values(await fetchSignedUrls(itemId))
    .map((product) => product?.[downloadKey]?.[relativeUrl])
    .find(Boolean)
}

async function runDownloadAndInstall(
  appName: string,
  installPath: string,
  basePath: string,
  action: 'installing' | 'updating',
  platform: HumbleInstallPlatform
): Promise<InstallResult> {
  const item = getLibraryItem(appName)
  if (!item) {
    logMissingItem(appName)
    return { status: 'error', error: 'Humble item not found in library' }
  }

  const download = getDownloadForApp(appName, platform)
  if (!download) {
    return {
      status: 'error',
      error: `Could not resolve a Humble download for ${platform}`
    }
  }

  const abort = createAbortController(appName)
  const gameSettings = await getAppSettings(appName)

  try {
    sendStatus(appName, action, installPath)

    const signedUrl = await resolveSignedUrl(
      item.id,
      download.variant.key,
      download.struct.url.web
    )
    if (!signedUrl) {
      throw new Error('Humble did not return a signed download URL')
    }

    const archive = await downloadToFile({
      url: signedUrl,
      basePath,
      appName,
      expectedMd5: download.struct.md5,
      abortSignal: abort.signal,
      onProgress: ({
        bytesDownloaded,
        totalBytes,
        percent,
        speedBytesPerSecond
      }) => {
        sendProgressUpdate({
          appName,
          runner: 'humble-bundle',
          status: action,
          progress: {
            bytes: Number((bytesDownloaded / (1024 * 1024)).toFixed(2)),
            percent: Number(percent.toFixed(1)),
            eta:
              calculateEta(bytesDownloaded, speedBytesPerSecond, totalBytes) ??
              '',
            downSpeed: Number((speedBytesPerSecond / (1024 * 1024)).toFixed(2)),
            folder: installPath
          }
        })
      }
    })

    if (action === 'updating' && existsSync(installPath)) {
      rmSync(installPath, { recursive: true, force: true })
    }
    mkdirSync(installPath, { recursive: true })

    await runInstaller({
      appName,
      archivePath: archive,
      installPath,
      title: item.title,
      gameSettings,
      platform
    })

    const executable = findGameExecutable(installPath, item.title, platform)
    if (!executable) {
      logWarning(
        `Could not auto-detect a launcher for ${appName}; the user may need to set the target executable`,
        LogPrefix.HumbleBundle
      )
    }

    saveInstall(
      appName,
      item.id,
      { install_path: installPath, platform, executable },
      download
    )
    sendStatus(appName, 'done')

    return { status: 'done' }
  } catch (error) {
    if (abort.signal.aborted) {
      return { status: 'abort' }
    }
    logError(
      [`Failed to ${action.replace('ing', '')} ${appName}:`, error],
      LogPrefix.HumbleBundle
    )
    sendStatus(appName, 'error')
    return { status: 'error', error: `${error}` }
  } finally {
    deleteAbortController(appName)
    cleanDownloadDir(basePath)
  }
}

export default class HumbleBundleGame implements Game {
  private readonly appName: string

  constructor(appName: string) {
    this.appName = appName
  }

  getGameInfo(): GameInfo {
    return (
      getGameInfo(this.appName) ??
      missingGameInfo(this.appName, 'humble-bundle', LogPrefix.HumbleBundle)
    )
  }

  async getSettings(): Promise<GameSettings> {
    return getAppSettings(this.appName)
  }

  async getExtraInfo(): Promise<ExtraInfo> {
    const info = this.getGameInfo()
    const screenshots = await getSteamScreenshotsByTitle(info.title)

    return {
      reqs: [],
      about: info.description
        ? {
            description: info.description,
            shortDescription: info.description
          }
        : undefined,
      screenshots,
      releaseDate: info.extra?.releaseDate
    }
  }

  async importGame(
    path: string,
    platform: InstallPlatform
  ): Promise<ExecResult> {
    const item = getLibraryItem(this.appName)
    if (!item) {
      logMissingItem(this.appName)
      return { stdout: '', stderr: 'Humble item not found' }
    }
    if (!existsSync(path)) {
      return { stdout: '', stderr: `Import path does not exist: ${path}` }
    }

    const humblePlatform = toHumblePlatform(platform)
    const executable = findGameExecutable(path, item.title, humblePlatform)

    saveInstall(
      this.appName,
      item.id,
      { install_path: path, platform: humblePlatform, executable },
      getDownloadForApp(this.appName, humblePlatform)
    )

    return { stdout: 'Imported', stderr: '' }
  }

  onInstallOrUpdateOutput(): void {
    // Progress is reported directly by runDownloadAndInstall.
  }

  async install(args: InstallArgs): Promise<InstallResult> {
    const platform = toHumblePlatform(args.platformToInstall)
    const installPath = join(
      args.path,
      this.getGameInfo().folder_name || this.appName
    )
    mkdirSync(installPath, { recursive: true })
    return runDownloadAndInstall(
      this.appName,
      installPath,
      args.path,
      'installing',
      platform
    )
  }

  async update(): Promise<InstallResult> {
    const installed = getInstalled(this.appName)
    if (!installed) {
      return { status: 'error', error: 'Game is not installed' }
    }
    return runDownloadAndInstall(
      this.appName,
      installed.install_path,
      dirname(installed.install_path),
      'updating',
      installed.platform
    )
  }

  isNative(): boolean {
    const platform = getInstalled(this.appName)?.platform
    if (platform === 'osx') return isMac
    if (platform === 'linux') return isLinux
    return isWindows
  }

  async addShortcuts(fromMenu?: boolean): Promise<void> {
    return addShortcutsUtil(this, fromMenu)
  }

  async removeShortcuts(): Promise<void> {
    return removeShortcutsUtil(this)
  }

  async launch(
    logWriter: LogWriter,
    _launchArguments?: LaunchOption,
    args?: string[]
  ): Promise<boolean> {
    const info = this.getGameInfo()
    if (!info.install.executable) {
      return showLaunchAborted(
        `No executable for ${this.appName}; auto-detection failed and the user has not set a target executable`,
        t(
          'humble.no_executable',
          'Zero could not find a launcher for this Humble game. Set the target executable in the game settings.'
        )
      )
    }

    if (
      isMac &&
      info.install.platform === 'osx' &&
      isThirtyTwoBitOnlyMachO(info.install.executable)
    ) {
      return showLaunchAborted(
        `${this.appName} is a 32-bit Intel build and cannot run on this macOS`,
        t(
          'humble.thirty_two_bit',
          'This game is a 32-bit Intel build and cannot run on this version of macOS. You can try the Windows version with Wine from the install dialog.'
        )
      )
    }

    return launchGame(this, logWriter, args ?? [])
  }

  async moveInstall(newInstallPath: string): Promise<InstallResult> {
    const result = await moveGameFiles(
      this.getGameInfo(),
      newInstallPath,
      LogPrefix.HumbleBundle
    )
    if (result.status === 'error') return result
    changeInstallPath(this.appName, result.installPath)
    return { status: 'done' }
  }

  async repair(): Promise<ExecResult> {
    const result = await this.update()
    if (result.status === 'done') {
      return { stdout: 'Repair finished', stderr: '' }
    }
    if (result.status === 'abort') {
      return { stdout: '', stderr: 'Repair aborted', abort: true }
    }
    return { stdout: '', stderr: result.error ?? 'Repair failed' }
  }

  async syncSaves(): Promise<CloudSyncResult> {
    return {
      appName: this.appName,
      runner: 'humble-bundle',
      state: 'failed',
      reason: 'not-supported',
      output: 'Cloud saves are not supported by Humble Bundle'
    }
  }

  async uninstall({ shouldRemovePrefix }: RemoveArgs): Promise<ExecResult> {
    const installed = getInstalled(this.appName)
    if (!installed) {
      logWarning(
        `Uninstall called for ${this.appName} but no install record exists`,
        LogPrefix.HumbleBundle
      )
      return { stdout: '', stderr: 'Game is not installed' }
    }

    sendStatus(this.appName, 'uninstalling')

    const attempt = async (what: string, action: () => unknown) => {
      try {
        await action()
      } catch (error) {
        logWarning([`Could not ${what}:`, error], LogPrefix.HumbleBundle)
      }
    }
    await attempt('remove desktop shortcuts', () => removeShortcutsUtil(this))
    await attempt('remove the Steam shortcut', () => removeNonSteamGame(this))
    if (shouldRemovePrefix) {
      await attempt('remove the Wine prefix', () =>
        removePrefix(this.appName, 'humble-bundle')
      )
    }

    const { install_path } = installed
    if (install_path && install_path !== '/') {
      await attempt(`remove install folder ${install_path}`, () =>
        rmSync(install_path, { recursive: true, force: true })
      )
    }

    await this.forceUninstall()
    removeRecentGame(this.appName)
    sendStatus(this.appName, 'done')

    logInfo('Finished uninstalling', LogPrefix.HumbleBundle)
    return { stdout: '', stderr: '' }
  }

  async forceUninstall(): Promise<void> {
    removeInstalled(this.appName)
    updateLibraryEntry(this.appName)
    sendFrontendMessage('refreshLibrary')
  }

  async stop(stopWine = true): Promise<void> {
    callAbortController(this.appName)
    const executable = getInstalled(this.appName)?.executable
    killPattern(executable ? basename(executable) : this.appName)

    if (stopWine && !this.isNative()) {
      const gameSettings = await this.getSettings()
      await shutdownWine(gameSettings)
    }
  }

  async isGameAvailable(): Promise<boolean> {
    const installed = getInstalled(this.appName)
    if (!installed || !existsSync(installed.install_path)) {
      return false
    }
    return installed.executable ? existsSync(installed.executable) : true
  }
}
