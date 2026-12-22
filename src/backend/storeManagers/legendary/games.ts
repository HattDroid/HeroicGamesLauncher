import { copyFileSync, existsSync } from 'graceful-fs'
import axios from 'axios'

import {
  ExecResult,
  ExtraInfo,
  GameInfo,
  GameSettings,
  InstallArgs,
  InstallPlatform,
  LaunchOption,
  CloudSyncResult
} from 'common/types'
import { GlobalConfig } from '../../config'
import { libraryManagerMap } from '..'
import {
  downloadFile,
  killPattern,
  sendGameStatusUpdate,
  shutdownWine,
  spawnAsync
} from '../../utils'
import {
  logDebug,
  logError,
  logInfo,
  logWarning,
  LogPrefix,
  createGameLogWriter
} from 'backend/logger'
import { httpStatus, summarizeError } from 'backend/utils/error_summary'
import { launchCleanup, getWinePath } from '../../launcher'
import {
  addShortcuts as addShortcutsUtil,
  removeShortcuts as removeShortcutsUtil
} from '../../shortcuts/shortcuts/shortcuts'
import { join } from 'path'
import { epicPlaytimeSyncQueue, gameInfoStore } from './electronStores'
import { removeNonSteamGame } from '../../shortcuts/nonesteamgame/nonesteamgame'
import shlex from 'shlex'
import { isOnline, runOnceWhenOnline } from '../../online_monitor'
import { Catalog, Product } from 'common/types/epic-graphql'
import { EpicPlaytimeSession } from 'common/types/legendary'
import { sendFrontendMessage } from '../../ipc'
import { Game } from 'common/types/game_manager'
import { parseLegendaryOutput } from 'backend/cloud_saves/parse'
import { backupSaves } from 'backend/cloud_saves/backup'
import {
  AllowedWineFlags,
  getWineFlags
} from 'backend/utils/compatibility_layers'
import {
  LegendaryAppName,
  LegendaryPlatform,
  NonEmptyString,
  PositiveInteger,
  LegendaryCommand
} from './commands'
import { isRetryableStatus } from './playtime'
import { LegendaryUser } from './user'
import thirdParty from './thirdParty'
import { formatEpicTags } from './thirdParty'
import { Path } from 'backend/schemas'
import { mkdirSync } from 'fs'
import { configStore } from 'backend/constants/key_value_stores'
import { epicRedistPath, legendaryInstalled } from './constants'
import { getEpicScreenshots } from '../storeManagerCommon/screenshots'
import { isCLINoGui, isMac, isWindows } from 'backend/constants/environment'
import { fakeEpicExePath } from 'backend/constants/paths'

import {
  DownloadProgress,
  getAppSettings,
  missingGameInfo,
  moveGameFiles,
  prepareStoreLaunch
} from '../storeManagerCommon/games'
import type LogWriter from 'backend/logger/log_writer'

function queuePlaytimeSession(
  session: EpicPlaytimeSession,
  accountId?: string
) {
  const queue = epicPlaytimeSyncQueue.get('queue', [])
  queue.push({ session, accountId })
  epicPlaytimeSyncQueue.set('queue', queue)
}

export default class LegendaryGame implements Game {
  private readonly appName: LegendaryAppName

  constructor(appName: LegendaryAppName) {
    this.appName = appName
  }

  /**
   * Alias for `LegendaryLibrary.getGameInfo(appName)`
   *
   * @returns GameInfo
   */
  getGameInfo(): GameInfo {
    return (
      libraryManagerMap['legendary'].getGameInfo(this.appName) ??
      missingGameInfo(this.appName, 'legendary', LogPrefix.Legendary)
    )
  }

  private async getProductSlug(namespace: string, title: string) {
    // If you want to change this graphql query, make sure it works for these games:
    // Rocket League
    // Alba - A Wildlife Adventure
    const graphql = {
      query: `{
          Catalog {
            catalogNs(namespace: "${namespace}") {
              mappings (pageType: "productHome") {
                pageSlug
                pageType
              }
            }
          }
      }`
    }

    try {
      const result = await axios(
        'https://launcher.store.epicgames.com/graphql',
        {
          data: graphql,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) EpicGamesLauncher'
          },
          method: 'POST'
        }
      )

      const res = result.data.data.Catalog as Catalog
      // Epic returns `null` for namespaces it does not know (DLCs, delisted
      // games, bundles), so this cannot assume the mapping list exists.
      const mappings = res.catalogNs?.mappings ?? []
      const slugMapping = mappings.find(
        (mapping) => mapping.pageType === 'productHome'
      )

      if (slugMapping) {
        return slugMapping.pageSlug
      } else {
        return this.slugFromTitle(title)
      }
    } catch (error) {
      logWarning(
        `Could not resolve the Epic product slug for ${title}: ${summarizeError(error)}`,
        LogPrefix.Legendary
      )
      return this.slugFromTitle(title)
    }
  }

  private async getExtraFromAPI(slug: string): Promise<ExtraInfo | null> {
    let lang = configStore.get('language', '')
    if (lang === 'pt') {
      lang = 'pt-BR'
    }
    if (lang === 'zh_Hans') {
      lang = 'zh-CN'
    }
    if (lang === 'es') {
      lang = 'es-ES'
    }

    const epicUrl = `https://store-content.ak.epicgames.com/api/${lang}/content/products/${slug}`

    try {
      const { data } = await axios({ method: 'GET', url: epicUrl })
      logInfo('Getting Info from Epic API', LogPrefix.Legendary)

      const about = data?.pages?.find(
        (e: { type: string }) => e.type === 'productHome'
      )

      if (about) {
        return {
          about: about.data.about,
          reqs: about.data.requirements.systems[0].details,
          releaseDate: about.data.meta.releaseDate?.substring(0, 19),
          genres: formatEpicTags(about.data.meta?.tags),
          storeUrl: `https://www.epicgames.com/store/product/${slug}`,
          screenshots: getEpicScreenshots(about.data.carousel)
        }
      } else {
        return null
      }
    } catch (error) {
      if (httpStatus(error) === 404) {
        // Normal for DLCs and games Epic no longer lists on the store page.
        logDebug(
          `Epic API has no content page for ${slug} (HTTP 404)`,
          LogPrefix.Legendary
        )
      } else {
        logWarning(
          `Failed to get info from Epic API for ${slug}: ${summarizeError(error)}`,
          LogPrefix.Legendary
        )
      }
      return null
    }
  }

  private async getExtraFromGraphql(
    namespace: string,
    slug: string
  ): Promise<ExtraInfo | null> {
    const graphql = {
      query: `{
        Product {
          sandbox(sandboxId: "${namespace}") {
            configuration {
              ... on StoreConfiguration {
                configs {
                  shortDescription
                  technicalRequirements {
                    macos {
                      minimum
                      recommended
                      title
                    }
                    windows {
                      minimum
                      recommended
                      title
                    }
                  }
                }
              }
            }
          }
        }
      }`
    }

    try {
      const result = await axios(
        'https://launcher.store.epicgames.com/graphql',
        {
          data: graphql,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) EpicGamesLauncher'
          },
          method: 'POST'
        }
      )

      const res = result.data.data.Product as Product

      const configuration = res.sandbox.configuration[0]

      if (!configuration) {
        return null
      }

      const requirements = configuration.configs.technicalRequirements.windows

      if (requirements) {
        return {
          about: {
            description: res.sandbox.configuration[0].configs.shortDescription,
            shortDescription: ''
          },
          reqs: requirements,
          storeUrl: `https://www.epicgames.com/store/product/${slug}`
        }
      } else {
        return null
      }
    } catch (error) {
      logError(error, LogPrefix.Legendary)
      return null
    }
  }

  private slugFromTitle(title: string): string {
    return title
      .toLowerCase()
      .replace(/[^a-z ]/g, '')
      .replaceAll(' ', '-')
  }

  private emptyExtraInfo = {
    about: {
      description: '',
      shortDescription: ''
    },
    reqs: [],
    storeUrl: ''
  }
  /**
   * Get extra info from Epic's API.
   *
   */
  async getExtraInfo(): Promise<ExtraInfo> {
    const { namespace, title } = this.getGameInfo()
    if (namespace === undefined) return this.emptyExtraInfo

    const cachedExtraInfo = gameInfoStore.get(namespace)
    if (cachedExtraInfo) {
      return cachedExtraInfo
    }
    if (!isOnline()) {
      return this.emptyExtraInfo
    }

    const slug = await this.getProductSlug(namespace, title)

    // try the API first, it works for most games
    let extraData = await this.getExtraFromAPI(slug)

    // if the API doesn't work, try graphql
    if (!extraData) {
      extraData = await this.getExtraFromGraphql(namespace, slug)
    }

    // if we have data, store it and return
    if (extraData) {
      gameInfoStore.set(namespace, extraData)
      return extraData
    } else {
      logDebug(
        `No extra info available for ${title} from the Epic API`,
        LogPrefix.Legendary
      )
      return {
        about: {
          description: '',
          shortDescription: ''
        },
        reqs: [],
        storeUrl: ''
      }
    }
  }

  /**
   * Alias for `GameConfig.get(appName).config`
   * If it doesn't exist, uses getSettings() instead.
   *
   * @returns GameConfig
   */
  async getSettings(): Promise<GameSettings> {
    return getAppSettings(this.appName)
  }

  /**
   * Parent folder to move app to.
   * Amends install path by adding the appropriate folder name.
   */
  async moveInstall(
    newInstallPath: string
  ): Promise<{ status: 'done' } | { status: 'error'; error: string }> {
    const gameInfo = this.getGameInfo()
    const moveResult = await moveGameFiles(
      gameInfo,
      newInstallPath,
      LogPrefix.Legendary
    )
    if (moveResult.status === 'error') return moveResult

    await libraryManagerMap['legendary'].changeGameInstallPath(
      this.appName,
      moveResult.installPath
    )
    return { status: 'done' }
  }

  // used when downloading games, store the download size read from Legendary's output
  private currentDownloadSize: number | undefined

  getCurrentDownloadSize() {
    return this.currentDownloadSize
  }

  setCurrentDownloadSize(size: number) {
    this.currentDownloadSize = size
  }

  private readonly progress = new DownloadProgress(
    this.appName,
    'legendary',
    LogPrefix.Legendary
  )

  onInstallOrUpdateOutput(
    action: 'installing' | 'updating',
    data: string,
    totalDownloadSize: number
  ) {
    const downloadSizeMatch = data.match(/Download size: ([\d.]+) MiB/)
    // store the download size, needed for correct calculation
    // when cancel/resume downloads
    if (downloadSizeMatch) {
      this.currentDownloadSize = parseFloat(downloadSizeMatch[1])
    }

    // original is in bytes, convert to MiB with 2 decimals
    const total = Math.round((totalDownloadSize / 1024 / 1024) * 100) / 100

    this.progress.read(
      action,
      data,
      () => this.getGameInfo().title,
      (bytes) => {
        const done = bytes + total - (this.currentDownloadSize ?? 0)
        const percent = Math.round((done / total) * 10000) / 100
        return percent >= 0 ? percent : undefined
      }
    )
  }

  /**
   * Update game.
   * Does NOT check for online connectivity.
   */
  async update(): Promise<{ status: 'done' | 'error' }> {
    sendGameStatusUpdate({
      appName: this.appName,
      runner: 'legendary',
      status: 'updating'
    })
    const { maxWorkers, downloadNoHttps } = GlobalConfig.get().getSettings()
    const installPlatform = this.getGameInfo().install.platform!
    const info = await libraryManagerMap['legendary'].getInstallInfo(
      this.appName,
      installPlatform
    )

    const command: LegendaryCommand = {
      subcommand: 'update',
      appName: this.appName,
      '-y': true,
      '--skip-sdl': true
    }
    if (maxWorkers) command['--max-workers'] = PositiveInteger.parse(maxWorkers)
    if (downloadNoHttps) command['--no-https'] = true

    const onOutput = (data: string) => {
      this.onInstallOrUpdateOutput(
        'updating',
        data,
        info.manifest?.download_size
      )
    }

    const updateLogWriter = await createGameLogWriter(
      this.appName,
      'legendary',
      'update'
    )
    const res = await libraryManagerMap['legendary'].runRunnerCommand(command, {
      abortId: this.appName,
      logWriters: [updateLogWriter],
      onOutput,
      logMessagePrefix: `Updating ${this.appName}`
    })

    sendGameStatusUpdate({
      appName: this.appName,
      runner: 'legendary',
      status: 'done'
    })

    if (res.error) {
      logError(
        ['Failed to update', `${this.appName}:`, res.error],
        LogPrefix.Legendary
      )
      return { status: 'error' }
    }
    return { status: 'done' }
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

  /**
   * Install game.
   * Does NOT check for online connectivity.
   */
  async install({ path, sdlList, platformToInstall }: InstallArgs): Promise<{
    status: 'done' | 'error' | 'abort'
    error?: string
  }> {
    const gameInfo = this.getGameInfo()
    if (gameInfo.thirdPartyManagedApp) {
      if (gameInfo.isEAManaged) {
        return this.installEA(gameInfo, platformToInstall)
      } else if (gameInfo.isUbisoftManaged) {
        return this.installUbisoft(gameInfo, platformToInstall)
      }

      logError(
        ['Third party app', gameInfo.thirdPartyManagedApp, 'not supported'],
        LogPrefix.Legendary
      )
      return { status: 'error' }
    }
    const { maxWorkers, downloadNoHttps } = GlobalConfig.get().getSettings()
    const info = await libraryManagerMap['legendary'].getInstallInfo(
      this.appName,
      platformToInstall
    )

    const command: LegendaryCommand = {
      subcommand: 'install',
      appName: this.appName,
      '--platform': LegendaryPlatform.parse(platformToInstall),
      '--base-path': Path.parse(path),
      '--skip-dlcs': true,
      '-y': true
    }
    if (maxWorkers) command['--max-workers'] = PositiveInteger.parse(maxWorkers)
    if (downloadNoHttps) command['--no-https'] = true
    if (sdlList?.length)
      command.sdlList = sdlList.map((tag) => NonEmptyString.parse(tag))
    else command['--skip-sdl'] = true

    let downloadSize = info.manifest.download_size
    if (
      'tag_download_size' in info.manifest &&
      info.manifest.tag_download_size?.length &&
      sdlList?.length
    ) {
      let taggedSize = 0
      for (const tag of sdlList) {
        taggedSize +=
          info.manifest.tag_download_size.find((tds) => tds.tag === tag)
            ?.size ?? 0
      }
      if (taggedSize) {
        downloadSize = taggedSize
      }
    }

    const onOutput = (data: string) => {
      this.onInstallOrUpdateOutput('installing', data, downloadSize)
    }

    const installLogWriter = await createGameLogWriter(
      this.appName,
      'legendary',
      'install'
    )
    let res = await libraryManagerMap['legendary'].runRunnerCommand(command, {
      abortId: this.appName,
      logWriters: [installLogWriter],
      onOutput,
      logMessagePrefix: `Installing ${this.appName}`
    })

    // try to run the install again with higher memory limit
    if (res.stderr.includes('MemoryError:')) {
      command['--max-shared-memory'] = PositiveInteger.parse(5000)
      res = await libraryManagerMap['legendary'].runRunnerCommand(command, {
        abortId: this.appName,
        logWriters: [installLogWriter],
        onOutput
      })
    }

    if (res.abort) {
      return { status: 'abort' }
    }

    if (res.error) {
      if (!res.error.includes('signal')) {
        logError(
          ['Failed to install', `${this.appName}:`, res.error],
          LogPrefix.Legendary
        )
      }
      return { status: 'error', error: res.error }
    }
    this.addShortcuts()

    libraryManagerMap['legendary'].refreshInstalled()

    return { status: 'done' }
  }

  private async installEA(
    gameInfo: GameInfo,
    platformToInstall: string
  ): Promise<{
    status: 'done' | 'error' | 'abort'
    error?: string
  }> {
    logInfo('Getting EA App installer', LogPrefix.Legendary)
    const installerPath = join(epicRedistPath, 'EAappInstaller.exe')

    if (!existsSync(epicRedistPath)) {
      mkdirSync(epicRedistPath, { recursive: true })
    }

    if (!existsSync(installerPath)) {
      try {
        await downloadFile({
          url: 'https://origin-a.akamaihd.net/EA-Desktop-Client-Download/installer-releases/EAappInstaller.exe',
          dest: installerPath
        })
      } catch (e) {
        return { status: 'error', error: `${e}` }
      }
    }

    if (isWindows) {
      const process = await spawnAsync(installerPath, [
        'EAX_LAUNCH_CLIENT=0',
        'IGNORE_INSTALLED=1'
      ])

      if (process.code !== null && process.code === 3) {
        return { status: 'abort' }
      }
    }

    await thirdParty.addInstalledGame(gameInfo.app_name, platformToInstall)

    return { status: 'done' }
  }

  async installUbisoft(
    gameInfo: GameInfo,
    platformToInstall: string
  ): Promise<{
    status: 'done' | 'error' | 'abort'
    error?: string
  }> {
    logInfo('Getting Ubisoft installer', LogPrefix.Legendary)
    const installerPath = join(epicRedistPath, 'UbisoftConnectInstaller.exe')

    if (!existsSync(epicRedistPath)) {
      mkdirSync(epicRedistPath, { recursive: true })
    }

    if (!existsSync(installerPath)) {
      try {
        await downloadFile({
          url: 'https://static3.cdn.ubi.com/orbit/launcher_installer/UbisoftConnectInstaller.exe',
          dest: installerPath
        })
      } catch (e) {
        return { status: 'error', error: `${e}` }
      }
    }

    if (isWindows) {
      const process = await spawnAsync(installerPath, ['/S'])

      if (process.code !== null && process.code === 3) {
        return { status: 'abort' }
      }
    }

    await thirdParty.addInstalledGame(gameInfo.app_name, platformToInstall)

    return { status: 'done' }
  }

  async uninstall(): Promise<ExecResult> {
    const gameInfo = this.getGameInfo()
    if (gameInfo.thirdPartyManagedApp) {
      await thirdParty.removeInstalledGame(this.appName)
      return { stdout: '', stderr: '' }
    }

    const command: LegendaryCommand = {
      subcommand: 'uninstall',
      appName: this.appName,
      '-y': true
    }

    const res = await libraryManagerMap['legendary'].runRunnerCommand(command, {
      abortId: this.appName,
      logMessagePrefix: `Uninstalling ${this.appName}`
    })

    if (res.error) {
      logError(
        ['Failed to uninstall', `${this.appName}:`, res.error],
        LogPrefix.Legendary
      )
    } else if (!res.abort) {
      libraryManagerMap['legendary'].installState(this.appName, false)
      await removeShortcutsUtil(this)
      await removeNonSteamGame(this)
    }
    sendFrontendMessage('refreshLibrary', 'legendary')
    return res
  }

  /**
   * Repair game.
   * Does NOT check for online connectivity.
   */
  async repair(): Promise<ExecResult> {
    const { maxWorkers, downloadNoHttps } = GlobalConfig.get().getSettings()

    const command: LegendaryCommand = {
      subcommand: 'repair',
      appName: this.appName,
      '-y': true,
      '--skip-sdl': true
    }
    if (maxWorkers) command['--max-workers'] = PositiveInteger.parse(maxWorkers)
    if (downloadNoHttps) command['--no-https'] = true

    const repairLogWriter = await createGameLogWriter(
      this.appName,
      'legendary',
      'repair'
    )
    const res = await libraryManagerMap['legendary'].runRunnerCommand(command, {
      abortId: this.appName,
      logWriters: [repairLogWriter],
      logMessagePrefix: `Repairing ${this.appName}`
    })

    if (res.error) {
      logError(
        ['Failed to repair', `${this.appName}:`, res.error],
        LogPrefix.Legendary
      )
    }
    return res
  }

  async importGame(
    folderPath: string,
    platform: InstallPlatform
  ): Promise<ExecResult> {
    const command: LegendaryCommand = {
      subcommand: 'import',
      appName: this.appName,
      installationDirectory: Path.parse(folderPath),
      '--with-dlcs': true,
      '--platform': LegendaryPlatform.parse(platform)
    }

    logInfo(`Importing ${this.appName}.`, LogPrefix.Legendary)

    const logWriter = await createGameLogWriter(
      this.appName,
      'legendary',
      'import'
    )
    const res = await libraryManagerMap['legendary'].runRunnerCommand(command, {
      abortId: this.appName,
      logWriters: [logWriter]
    })
    this.addShortcuts()
    const errorMatch = res.stderr.match(/^.*ERROR:.*$/gm)?.join('') ?? ''
    res.error = (res.error ?? '') + errorMatch
    if (res.error) {
      logError(
        ['Failed to import', `${this.appName}:`, res.error],
        LogPrefix.Legendary
      )
    }
    return res
  }

  /**
   * Sync saves.
   * Does NOT check for online connectivity.
   */
  async syncSaves(arg: string, path: string): Promise<CloudSyncResult> {
    const result: CloudSyncResult = {
      appName: this.appName,
      runner: 'legendary',
      state: 'failed',
      output: ''
    }

    if (!path) {
      logError(
        'No path provided for SavesSync, check your settings!',
        LogPrefix.Legendary
      )
      return { ...result, reason: 'no-path', output: 'No path provided.' }
    }

    if (arg === '--skip-upload' || arg === '--force-download') {
      const backedUp = backupSaves({
        appName: this.appName,
        runner: 'legendary',
        title: this.getGameInfo().title,
        locations: [path],
        force: true
      })
      if (!backedUp) {
        return {
          ...result,
          reason: 'provider-error',
          output:
            'Could not back up the current saves, aborting the download to protect them'
        }
      }
    }

    const command: LegendaryCommand = {
      subcommand: 'sync-saves',
      appName: this.appName,
      [arg]: true,
      '--save-path': Path.parse(path),
      '-y': true
    }

    let fullOutput = ''
    const res = await libraryManagerMap['legendary'].runRunnerCommand(command, {
      abortId: this.appName,
      logMessagePrefix: `Syncing saves for ${this.getGameInfo().title}`,
      onOutput: (output) => (fullOutput += output),
      waitForChildProcesses: false
    })

    if (res.error) {
      logError(
        ['Failed to sync saves for', `${this.appName}:`, res.error],
        LogPrefix.Legendary
      )
    }

    const parsed = parseLegendaryOutput(res.stdout, res.stderr)
    if (res.error || res.abort) {
      parsed.state = 'failed'
      parsed.reason = 'provider-error'
    }

    if (parsed.state !== 'failed') {
      backupSaves({
        appName: this.appName,
        runner: 'legendary',
        title: this.getGameInfo().title,
        locations: [path]
      })
    }

    return {
      ...result,
      state: parsed.state,
      action: parsed.action,
      reason: parsed.reason,
      remoteDate: parsed.remoteDate,
      localDate: parsed.localDate,
      output: fullOutput
    }
  }

  async launch(
    logWriter: LogWriter,
    launchArguments?: LaunchOption,
    args: string[] = [],
    skipVersionCheck = false
  ): Promise<boolean> {
    const prepared = await prepareStoreLaunch(
      this,
      this.appName,
      'legendary',
      logWriter
    )
    if (!prepared) return false
    const { gameSettings, gameInfo, rpcClient, offlineMode, env, wrappers } =
      prepared

    const languageCode =
      gameSettings.language || configStore.get('language', '')

    if (
      ![undefined, '0', 'false'].includes(env['USE_FAKE_EPIC_EXE']) &&
      existsSync(fakeEpicExePath)
    ) {
      if (isWindows) {
        env['LEGENDARY_WRAPPER_EXE'] = fakeEpicExePath
      } else {
        // on linux and mac, we copy the fake exe
        const fakeExeWinPath = 'C:\\windows\\command\\EpicGamesLauncher.exe'
        const fakeEpicExePathInPrefix = await getWinePath({
          path: fakeExeWinPath,
          gameSettings,
          variant: 'unix'
        })

        // we copy the file inside the prefix to avoid permission issues
        if (!existsSync(fakeEpicExePathInPrefix))
          copyFileSync(fakeEpicExePath, fakeEpicExePathInPrefix)
        env['LEGENDARY_WRAPPER_EXE'] = fakeExeWinPath
      }
    }

    let wineFlags: AllowedWineFlags = {}
    if (!prepared.isNative) {
      wineFlags = await getWineFlags(gameSettings, shlex.join(wrappers))
    } else if (wrappers.length) {
      wineFlags = {
        '--wrapper': NonEmptyString.parse(shlex.join(wrappers))
      }
    }

    const appNameToLaunch =
      launchArguments?.type === 'dlc'
        ? launchArguments.dlcAppName
        : this.appName

    const launchArgumentArgs =
      launchArguments &&
      (launchArguments.type === undefined || launchArguments.type === 'basic')
        ? launchArguments.parameters
        : undefined

    const command: LegendaryCommand = {
      subcommand: 'launch',
      appName: LegendaryAppName.parse(appNameToLaunch),
      extraArguments: [...args, launchArgumentArgs, gameSettings.launcherArgs]
        .filter(Boolean)
        .join(' '),
      ...wineFlags
    }
    if (skipVersionCheck || gameSettings.ignoreGameUpdates)
      command['--skip-version-check'] = true
    if (languageCode) command['--language'] = NonEmptyString.parse(languageCode)
    if (launchArguments?.type === 'altExe')
      command['--override-exe'] = launchArguments.executable
    else if (gameSettings.targetExe)
      command['--override-exe'] = Path.parse(gameSettings.targetExe)
    if (offlineMode) command['--offline'] = true
    if (isCLINoGui) command['--skip-version-check'] = true
    if (gameInfo.isEAManaged) command['--origin'] = true
    if (gameInfo.isUbisoftManaged) command['--ubisoft'] = true

    sendGameStatusUpdate({
      appName: this.appName,
      runner: 'legendary',
      status: 'playing'
    })

    const { error } = await libraryManagerMap['legendary'].runRunnerCommand(
      command,
      {
        abortId: this.appName,
        env,
        wrappers: wrappers,
        logMessagePrefix: `Launching ${gameInfo.title}`,
        logWriters: gameSettings.verboseLogs ? [logWriter] : []
      }
    )

    launchCleanup(rpcClient)

    return !error
  }

  isNative(): boolean {
    const gameInfo = this.getGameInfo()

    if (isWindows) {
      return true
    }

    if (isMac && gameInfo?.install?.platform === 'Mac') {
      return true
    }

    return false
  }

  async forceUninstall() {
    // Modify Legendary installed.json file:
    try {
      await libraryManagerMap['legendary'].runRunnerCommand(
        {
          subcommand: 'uninstall',
          appName: this.appName,
          '-y': true,
          '--keep-files': true
        },
        {
          abortId: this.appName
        }
      )

      sendFrontendMessage('refreshLibrary', 'legendary')
    } catch (error) {
      logError(
        [
          `Error reading ${legendaryInstalled}, could not complete operation:`,
          error
        ],
        LogPrefix.Legendary
      )
    }
  }

  // Could be removed if legendary handles SIGKILL and SIGTERM for us
  // which is send via AbortController
  async stop(stopWine = true) {
    // until the legendary bug gets fixed, kill legendary on mac
    // not a perfect solution but it's the only choice for now

    // @adityaruplaha: this is kinda arbitary and I don't understand it.
    const pattern = isWindows ? 'legendary' : this.appName
    killPattern(pattern)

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

  async updateEpicPlaytime(startPlayingDate: Date, finishedPlayingDate: Date) {
    const sessionMinutes =
      (finishedPlayingDate.getTime() - startPlayingDate.getTime()) / 1000 / 60

    if (sessionMinutes < 1) {
      return
    }

    const session: EpicPlaytimeSession = {
      appName: this.appName,
      startTime: startPlayingDate.toISOString(),
      endTime: finishedPlayingDate.toISOString()
    }

    if (!isOnline()) {
      logWarning('App offline, unable to post new session at this time', {
        prefix: LogPrefix.Legendary
      })
      queuePlaytimeSession(session)
      runOnceWhenOnline(() =>
        libraryManagerMap['legendary'].syncQueuedEpicPlaytime()
      )
      return
    }

    const auth = await LegendaryUser.getAuthToken()
    if (!auth) {
      logWarning('Unable to post session, credentials not present', {
        prefix: LogPrefix.Legendary
      })
      queuePlaytimeSession(session)
      return
    }

    const response = await libraryManagerMap['legendary']
      .postEpicPlaytimeSession(session)
      .catch(() => null)

    if (!response) {
      logError('Failed to post session', { prefix: LogPrefix.Legendary })
      queuePlaytimeSession(session, auth.accountId)
      return
    }

    if (response.status < 200 || response.status >= 300) {
      if (!isRetryableStatus(response.status)) {
        logWarning(
          ['Discarding playtime session rejected with HTTP', response.status],
          LogPrefix.Legendary
        )
        return
      }

      logError('Failed to post session', { prefix: LogPrefix.Legendary })
      queuePlaytimeSession(session, auth.accountId)
      return
    }

    logInfo('Posted session to Epic', { prefix: LogPrefix.Legendary })
  }
}
