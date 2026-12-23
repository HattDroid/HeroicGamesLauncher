import {
  ExecResult,
  ExtraInfo,
  GameInfo,
  GameSettings,
  InstallArgs,
  LaunchOption,
  CloudSyncResult
} from 'common/types'
import { Game, InstallResult } from 'common/types/game_manager'
import { libraryManagerMap } from '..'
import {
  LogPrefix,
  logDebug,
  logError,
  createGameLogWriter
} from 'backend/logger'
import { launchCleanup } from 'backend/launcher'
import { existsSync } from 'graceful-fs'
import { getWineFlagsArray } from 'backend/utils/compatibility_layers'
import shlex from 'shlex'
import { killPattern, sendGameStatusUpdate, shutdownWine } from 'backend/utils'
import { GlobalConfig } from 'backend/config'
import {
  addShortcuts as addShortcutsUtil,
  removeShortcuts as removeShortcutsUtil
} from '../../shortcuts/shortcuts/shortcuts'
import {
  removeNonSteamGame
} from 'backend/shortcuts/nonesteamgame/nonesteamgame'
import { sendFrontendMessage } from '../../ipc'
import setup from './setup'
import { isLinux, isWindows } from 'backend/constants/environment'

import {
  DownloadProgress,
  getAppSettings,
  missingGameInfo,
  moveGameFiles,
  prepareStoreLaunch
} from '../storeManagerCommon/games'
import type LogWriter from 'backend/logger/log_writer'

export default class NileGameManager implements Game {
  private readonly id: string

  private readonly progress: DownloadProgress

  constructor(id: string) {
    this.id = id
    this.progress = new DownloadProgress(id, 'nile', LogPrefix.Nile)
  }

  async getSettings(): Promise<GameSettings> {
    return getAppSettings(this.id)
  }

  getGameInfo(): GameInfo {
    return (
      libraryManagerMap['nile'].getGameInfo(this.id) ??
      missingGameInfo(this.id, 'nile', LogPrefix.Nile)
    )
  }

  async getExtraInfo(): Promise<ExtraInfo> {
    const info = this.getGameInfo()
    return {
      reqs: [],
      about: info?.description
        ? {
            description: info.description,
            shortDescription: info.description
          }
        : undefined,
      releaseDate: info?.extra?.releaseDate,
      genres: info?.extra?.genres,
      screenshots: info?.extra?.screenshots
    }
  }

  async importGame(folderPath: string): Promise<ExecResult> {
    const importLogWriter = await createGameLogWriter(this.id, 'nile', 'import')
    const res = await libraryManagerMap['nile'].runRunnerCommand(
      ['import', '--path', folderPath, this.id],
      {
        abortId: this.id,
        logWriters: [importLogWriter],
        logMessagePrefix: `Importing ${this.id}`
      }
    )

    if (res.abort) {
      return res
    }

    if (res.error) {
      logError(['Failed to import', `${this.id}:`, res.error], LogPrefix.Nile)
      return res
    }

    const errorMatch = res.stderr.match(/ERROR \[IMPORT]:\t(.*)/)
    if (errorMatch) {
      logError(
        ['Failed to import', `${this.id}:`, errorMatch[1]],
        LogPrefix.Nile
      )
      return {
        ...res,
        error: errorMatch[1]
      }
    }

    try {
      this.addShortcuts()
      libraryManagerMap['nile'].installState(this.id, true)
    } catch (error) {
      logError(['Failed to import', `${this.id}:`, error], LogPrefix.Nile)
    }

    return res
  }

  onInstallOrUpdateOutput(action: 'installing' | 'updating', data: string) {
    this.progress.read(action, data, () => this.getGameInfo().title)
  }

  async install({ path }: InstallArgs): Promise<InstallResult> {
    const { maxWorkers } = GlobalConfig.get().getSettings()
    const workers = maxWorkers ? ['--max-workers', `${maxWorkers}`] : []

    const commandParts = ['install', '--base-path', path, ...workers, this.id]

    const onOutput = (data: string) => {
      this.onInstallOrUpdateOutput('installing', data)
    }

    const installLogWriter = await createGameLogWriter(
      this.id,
      'nile',
      'install'
    )
    const res = await libraryManagerMap['nile'].runRunnerCommand(commandParts, {
      abortId: this.id,
      logWriters: [installLogWriter],
      onOutput,
      logMessagePrefix: `Installing ${this.id}`
    })

    if (res.abort) {
      return { status: 'abort' }
    }

    if (res.error) {
      if (!res.error.includes('signal')) {
        logError(['Failed to install', this.id, res.error], LogPrefix.Nile)
      }
      return { status: 'error', error: res.error }
    }
    this.addShortcuts()
    libraryManagerMap['nile'].installState(this.id, true)
    const metadata = libraryManagerMap['nile'].getInstallMetadata(this.id)

    if (isWindows) {
      await setup(this.id, metadata?.path)
    }

    return { status: 'done' }
  }

  isNative(): boolean {
    return isWindows
  }

  /**
   * Adds a desktop shortcut to $HOME/Desktop and to /usr/share/applications
   * so that the game can be opened from the start menu and the desktop folder.
   * Both can be disabled with addDesktopShortcuts and addStartMenuShortcuts
   * @async
   * @public
   */
  async addShortcuts(fromMenu?: boolean) {
    return addShortcutsUtil(this, fromMenu)
  }

  /**
   * Removes a desktop shortcut from $HOME/Desktop and to $HOME/.local/share/applications
   * @async
   * @public
   */
  async removeShortcuts() {
    return removeShortcutsUtil(this)
  }

  async launch(
    logWriter: LogWriter,
    launchArguments?: LaunchOption,
    args: string[] = []
  ): Promise<boolean> {
    const prepared = await prepareStoreLaunch(
      this,
      this.id,
      'nile',
      logWriter
    )
    if (!prepared) return false
    const { gameSettings, gameInfo, rpcClient, env, wrappers } = prepared

    let exeOverrideFlag: string[] = []
    if (launchArguments?.type === 'altExe') {
      exeOverrideFlag = ['--override-exe', launchArguments.executable]
    } else if (gameSettings.targetExe) {
      exeOverrideFlag = ['--override-exe', gameSettings.targetExe]
    }

    let wineFlag: string[] = []
    if (!prepared.isNative) {
      wineFlag = [
        ...(await getWineFlagsArray(gameSettings, shlex.join(wrappers))),
        '--wine-prefix',
        gameSettings.winePrefix
      ]
    } else if (wrappers.length) {
      wineFlag = ['--wrapper', shlex.join(wrappers)]
    }

    const launchArgumentsArgs =
      launchArguments &&
      (launchArguments.type === undefined || launchArguments.type === 'basic')
        ? launchArguments.parameters
        : ''

    const commandParts = [
      'launch',
      ...exeOverrideFlag, // Check if this works
      ...wineFlag,
      ...shlex.split(launchArgumentsArgs),
      ...shlex.split(gameSettings.launcherArgs ?? ''),
      this.id,
      ...args
    ]

    sendGameStatusUpdate({
      appName: this.id,
      runner: 'nile',
      status: 'playing'
    })

    const { error } = await libraryManagerMap['nile'].runRunnerCommand(
      commandParts,
      {
        abortId: this.id,
        env,
        wrappers,
        logMessagePrefix: `Launching ${gameInfo.title}`,
        logWriters: [logWriter],
        waitForChildProcesses: true
      }
    )

    if (error) {
      logError(['Error launching game:', error], LogPrefix.Nile)
    }

    launchCleanup(rpcClient)

    return !error
  }

  async moveInstall(newInstallPath: string): Promise<InstallResult> {
    const gameInfo = this.getGameInfo()
    const moveResult = await moveGameFiles(
      gameInfo,
      newInstallPath,
      LogPrefix.Nile
    )
    if (moveResult.status === 'error') return moveResult

    await libraryManagerMap['nile'].changeGameInstallPath(
      this.id,
      moveResult.installPath
    )
    return { status: 'done' }
  }

  async repair(): Promise<ExecResult> {
    const installInfo = this.getGameInfo()
    const { install_path } = installInfo.install ?? {}

    if (!install_path) {
      const error = `Could not find install path for ${this.id}`
      logError(error, LogPrefix.Nile)
      return {
        stderr: '',
        stdout: '',
        error
      }
    }

    logDebug([this.id, 'is installed at', install_path], LogPrefix.Nile)
    const repairLogWriter = await createGameLogWriter(this.id, 'nile', 'repair')
    const res = await libraryManagerMap['nile'].runRunnerCommand(
      ['verify', '--path', install_path, this.id],
      {
        abortId: this.id,
        logWriters: [repairLogWriter],
        logMessagePrefix: `Repairing ${this.id}`
      }
    )

    if (res.error) {
      logError(['Failed to repair', `${this.id}:`, res.error], LogPrefix.Nile)
    }

    return res
  }

  async syncSaves(): Promise<CloudSyncResult> {
    // Amazon Games doesn't support cloud saves
    return {
      appName: this.id,
      runner: 'nile',
      state: 'failed',
      reason: 'not-supported',
      output: ''
    }
  }

  // FIXME: This doesn't respect the `RemoveArgs` passed to it
  async uninstall(): Promise<ExecResult> {
    const commandParts = ['uninstall', this.id]

    const res = await libraryManagerMap['nile'].runRunnerCommand(commandParts, {
      abortId: this.id,
      logMessagePrefix: `Uninstalling ${this.id}`
    })

    if (res.error) {
      logError(
        ['Failed to uninstall', `${this.id}:`, res.error],
        LogPrefix.Nile
      )
    } else if (!res.abort) {
      await removeShortcutsUtil(this)
      await removeNonSteamGame(this)
      libraryManagerMap['nile'].installState(this.id, false)
    }
    sendFrontendMessage('refreshLibrary', 'nile')
    return res
  }

  async update(): Promise<InstallResult> {
    const { maxWorkers } = GlobalConfig.get().getSettings()
    const workers = maxWorkers ? ['--max-workers', `${maxWorkers}`] : []

    const commandParts = ['update', ...workers, this.id]

    const onOutput = (data: string) => {
      this.onInstallOrUpdateOutput('updating', data)
    }

    const updateLogWriter = await createGameLogWriter(this.id, 'nile', 'update')
    const res = await libraryManagerMap['nile'].runRunnerCommand(commandParts, {
      abortId: this.id,
      logWriters: [updateLogWriter],
      onOutput,
      logMessagePrefix: `Updating ${this.id}`
    })

    if (res.abort) {
      return { status: 'abort' }
    }

    if (res.error) {
      if (!res.error.includes('signal')) {
        logError(['Failed to update', this.id, res.error], LogPrefix.Nile)
      }
      return { status: 'error', error: res.error }
    }

    sendGameStatusUpdate({
      appName: this.id,
      runner: 'nile',
      status: 'done'
    })

    return { status: 'done' }
  }

  async forceUninstall() {
    libraryManagerMap['nile'].removeFromInstalledConfig(this.id)
    sendFrontendMessage('refreshLibrary', 'nile')
  }

  async stop(stopWine = true) {
    // On Windows, aborting the command already ended everything it started.
    // Nile may be busy with another game, so it can't be ended by name.
    if (!isWindows) killPattern(isLinux ? this.id : 'nile')

    if (stopWine && !this.isNative()) {
      const gameSettings = await this.getSettings()
      await shutdownWine(gameSettings)
    }
  }

  async isGameAvailable(): Promise<boolean> {
    const { is_installed, install } = this.getGameInfo()
    return Boolean(
      is_installed && install.install_path && existsSync(install.install_path)
    )
  }
}
