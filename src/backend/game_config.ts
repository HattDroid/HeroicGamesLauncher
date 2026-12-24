import { existsSync, rmSync } from 'graceful-fs'
import { join } from 'path'

import { AppSettings, GameSettings } from 'common/types'
import {
  GlobalConfig,
  migrateLegacyBooleans,
  readConfigFile,
  writeConfigFile
} from './config'
import { logError, logInfo, LogPrefix } from 'backend/logger'
import { isMac, isWindows } from './constants/environment'
import { sharedWinePrefix, gamesConfigPath, userHome } from './constants/paths'

/** Settings a game takes from the global ones until it has its own */
const INHERITED_SETTINGS = [
  'autoInstallDxvk',
  'autoInstallDxvkNvapi',
  'autoInstallVkd3d',
  'DXVKFpsCap',
  'preferSystemLibs',
  'autoSyncSaves',
  'enableEsync',
  'enableMsync',
  'enableFSR',
  'enableFsync',
  'enableWineWayland',
  'enableHDR',
  'hdrMode',
  'nvapiMode',
  'disableNTSync',
  'fsr4Upgrade',
  'dlssUpgrade',
  'useOptiScaler',
  'umuGameId',
  'disableProtonFixes',
  'enableWoW64',
  'enableDXVKFpsLimit',
  'maxSharpness',
  'launcherArgs',
  'nvidiaPrime',
  'offlineMode',
  'enviromentOptions',
  'wrapperOptions',
  'savesPath',
  'showFps',
  'showMangohud',
  'targetExe',
  'useGameMode',
  'battlEyeRuntime',
  'eacRuntime',
  'beforeLaunchScriptPath',
  'afterLaunchScriptPath',
  'gamescope',
  'verboseLogs',
  'advertiseAvxForRosetta'
] as const satisfies (keyof AppSettings)[]

/** The settings of one game. Use the static method get(). */
export class GameConfig {
  private static instances = new Map<string, GameConfig>()

  public config: GameSettings
  readonly path: string

  private constructor(readonly appName: string) {
    this.path = join(gamesConfigPath, appName + '.json')
    this.config = this.readSettings()
  }

  public static get(appName: string): GameConfig {
    let instance = GameConfig.instances.get(appName)
    if (!instance) {
      instance = new GameConfig(appName)
      GameConfig.instances.set(appName, instance)
    }
    return instance
  }

  /** Makes every game read its file again, after a backup replaced them */
  public static forgetAll() {
    GameConfig.instances.clear()
  }

  /** Deletes the settings, a later installation starts with the default ones */
  public static remove(appName: string) {
    GameConfig.instances.delete(appName)
    rmSync(join(gamesConfigPath, appName + '.json'), { force: true })
  }

  /** Always reads the file, regardless of `this.config`. */
  public async getSettings(): Promise<GameSettings> {
    return this.readSettings()
  }

  private readSettings(): GameSettings {
    const globalSettings = GlobalConfig.get().getSettings()

    const defaults = {
      ...Object.fromEntries(
        INHERITED_SETTINGS.map((key) => [key, globalSettings[key]])
      ),
      enviromentOptions: [...globalSettings.enviromentOptions],
      language: '', // we want to fallback to '' always here, fallback lang for games should be ''
      steamRuntime: globalSettings.defaultSteamRuntime ?? false
    } as GameSettings

    // only set the `disableUMU` default value when getting settings for a new game
    // we want it to be `undefined` for games that were installed already
    if (!existsSync(this.path)) defaults.disableUMU = false

    const { data, error } = readConfigFile(this.path)
    if (error) {
      logError(
        [`Settings file is damaged, please check ${this.path}:`, error],
        LogPrefix.Backend
      )
    }
    const gameSettings = (data[this.appName] ?? {}) as GameSettings
    migrateLegacyBooleans(gameSettings)

    if (!isWindows) {
      defaults.wineVersion = globalSettings.wineVersion
      defaults.winePrefix = globalSettings.winePrefix || sharedWinePrefix
      if (isMac) {
        defaults.wineCrossoverBottle = globalSettings.wineCrossoverBottle
      }
      if (gameSettings.winePrefix) {
        gameSettings.winePrefix = gameSettings.winePrefix.replace(
          /^~/,
          userHome
        )
      }
    }

    return { ...defaults, ...gameSettings }
  }

  public setSetting(key: string, value: unknown) {
    this.config[key as keyof GameSettings] = value as never
    logInfo(`${this.appName}: Setting ${key} to ${JSON.stringify(value)}`)
    this.flush()
  }

  /** Values are written as they are, also when they match the global ones. */
  public flush() {
    const settings: Partial<GameSettings> = { ...this.config }
    const { defaultSteamRuntime } = GlobalConfig.get().getSettings()
    if (settings.steamRuntime === defaultSteamRuntime) {
      delete settings.steamRuntime
    }
    writeConfigFile(this.path, {
      [this.appName]: settings,
      version: 'v0',
      explicit: true
    })
  }
}
