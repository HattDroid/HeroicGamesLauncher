import {
  ExecResult,
  ExtraInfo,
  GameInfo,
  GameSettings,
  LaunchOption,
  CloudSyncResult
} from 'common/types'
import { libraryStore } from './electronStores'
import { killPattern, shutdownWine } from '../../utils'
import { sendFrontendMessage } from '../../ipc'
import { logWarning } from 'backend/logger'
import { basename } from 'path'
import { existsSync } from 'graceful-fs'
import {
  addShortcuts as addShortcutsUtil,
  removeShortcuts as removeShortcutsUtil
} from '../../shortcuts/shortcuts/shortcuts'
import {
  getAppSettings,
  launchGame
} from 'backend/storeManagers/storeManagerCommon/games'
import { Game, InstallResult } from 'common/types/game_manager'
import { removeRecentGame } from 'backend/recent_games/recent_games'
import { isLinux, isMac, isWindows } from 'backend/constants/environment'
import { removeNonSteamGame } from 'backend/shortcuts/nonesteamgame/nonesteamgame'
import { getSteamScreenshotsByTitle } from 'backend/storeManagers/storeManagerCommon/steam_storefront'

import type LogWriter from 'backend/logger/log_writer'

export default class SideloadGame implements Game {
  private readonly id: string

  constructor(id: string) {
    this.id = id
  }

  getGameInfo(): GameInfo {
    const info = libraryStore
      .peek('games', [])
      .find((app) => app.app_name === this.id)
    if (!info) {
      // @ts-expect-error TODO: As with LegendaryGame and GOGGame, handle this properly
      return {}
    }
    return structuredClone(info)
  }

  async getSettings(): Promise<GameSettings> {
    return getAppSettings(this.id)
  }

  async addShortcuts(fromMenu?: boolean): Promise<void> {
    return addShortcutsUtil(this, fromMenu)
  }

  async removeShortcuts(): Promise<void> {
    return removeShortcutsUtil(this)
  }

  async isGameAvailable(): Promise<boolean> {
    const { install, launchUrl } = this.getGameInfo()
    return (
      !!launchUrl ||
      install?.platform === 'Browser' ||
      (!!install?.executable && existsSync(install.executable))
    )
  }

  async launch(
    logWriter: LogWriter,
    launchArguments?: LaunchOption,
    args: string[] = []
  ): Promise<boolean> {
    return launchGame(this, logWriter, args)
  }

  async stop(): Promise<void> {
    const { install, launchUrl } = this.getGameInfo()
    const executable = install?.executable

    if (executable) killPattern(basename(executable))

    if ((executable || launchUrl) && !this.isNative()) {
      await shutdownWine(await this.getSettings())
    }
  }

  async uninstall(): Promise<ExecResult> {
    // These need the title and program of the game, which are gone afterwards
    await removeShortcutsUtil(this)
    await removeNonSteamGame(this)
    await removeRecentGame(this.id)

    libraryStore.set(
      'games',
      libraryStore.get('games', []).filter((game) => game.app_name !== this.id)
    )
    sendFrontendMessage('refreshLibrary', 'sideload')
    return { stderr: '', stdout: '' }
  }

  isNative(): boolean {
    const platform = this.getGameInfo().install?.platform
    if (!platform) return false
    return (
      platform === 'Browser' ||
      isWindows ||
      (isMac && platform === 'Mac') ||
      (isLinux && platform.toLowerCase() === 'linux')
    )
  }

  async getExtraInfo(): Promise<ExtraInfo> {
    return {
      about: { description: '', shortDescription: '' },
      reqs: [],
      storeUrl: '',
      screenshots: await getSteamScreenshotsByTitle(
        this.getGameInfo().title ?? ''
      )
    }
  }

  private warnNotImplemented(method: string) {
    logWarning(
      `${method} not implemented on Sideload Game Manager. called for ID = ${this.id}`
    )
  }

  async moveInstall(): Promise<InstallResult> {
    this.warnNotImplemented('moveInstall')
    return { status: 'error' }
  }

  async repair(): Promise<ExecResult> {
    this.warnNotImplemented('repair')
    return { stderr: '', stdout: '' }
  }

  async syncSaves(): Promise<CloudSyncResult> {
    this.warnNotImplemented('syncSaves')
    return {
      appName: this.id,
      runner: 'sideload',
      state: 'failed',
      reason: 'not-supported',
      output: ''
    }
  }

  async forceUninstall(): Promise<void> {
    this.warnNotImplemented('forceUninstall')
  }

  async install(): Promise<InstallResult> {
    this.warnNotImplemented('install')
    return { status: 'error' }
  }

  async importGame(): Promise<ExecResult> {
    return { stderr: '', stdout: '' }
  }

  async update(): Promise<{ status: 'done' | 'error' }> {
    return { status: 'error' }
  }
}
