import { GameInfo, GameSettings, InstallProgress, Runner } from 'common/types'
import {
  getSideloadPreset,
  getSideloadPresetLaunchArgs,
  getSideloadPresetLaunchEnv
} from 'common/sideload_presets'
import { GameConfig } from '../../game_config'
import {
  getRunnerLogWriter,
  logError,
  logInfo,
  LogPrefix,
  logWarning
} from 'backend/logger'
import { basename, dirname } from 'path'
import { constants as FS_CONSTANTS } from 'graceful-fs'
import i18next from 'i18next'
import {
  callRunner,
  getKnownFixesEnvVariables,
  launchCleanup,
  prepareLaunch,
  prepareWineLaunch,
  runWineCommand,
  setupEnvVars,
  setupWrapperEnvVars,
  setupWrappers
} from '../../launcher'
import { access, chmod } from 'fs/promises'
import shlex from 'shlex'
import { showDialogBoxModalAuto } from '../../dialog/dialog'
import {
  createAbortController,
  deleteAbortController
} from '../../utils/aborthandler/aborthandler'
import { BrowserWindow, dialog, Menu, shell } from 'electron'
import {
  moveOnUnix,
  moveOnWindows,
  sendGameStatusUpdate,
  sendProgressUpdate
} from 'backend/utils'
import { isUmuSupported } from 'backend/utils/compatibility_layers'
import { getUmuId } from 'backend/wiki_game_info/umu/utils'
import { isLinux, isMac, isWindows } from 'backend/constants/environment'
import { windowIcon } from 'backend/constants/paths'

import type LogWriter from 'backend/logger/log_writer'
import { Game } from '../../../common/types/game_manager'

export async function getAppSettings(appName: string): Promise<GameSettings> {
  return (
    GameConfig.get(appName).config ||
    (await GameConfig.get(appName).getSettings())
  )
}

/** What a store returns for a game which it does not know (anymore) */
export function missingGameInfo(
  appName: string,
  runner: Runner,
  logPrefix: LogPrefix
): GameInfo {
  logError(
    [
      'Could not get game info for',
      `${appName},`,
      'returning empty object. Something is probably gonna go wrong soon'
    ],
    logPrefix
  )
  return {
    app_name: '',
    runner,
    art_cover: '',
    art_square: '',
    install: {},
    is_installed: false,
    title: '',
    canRunOffline: false
  }
}

export function logGamesList(
  runner: 'gog' | 'zoom' | 'steam',
  games: GameInfo[]
) {
  const lines = games
    .map(
      ({ title, app_name, install, is_installed }) =>
        `* ${title} (App name: ${app_name})${install?.is_dlc ? ' - DLC' : ''}${is_installed ? ' - Installed' : ''}`
    )
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
  void getRunnerLogWriter(runner).logInfo(
    `Games List:\n${lines.join('\n')}\n\nTotal: ${lines.length}\n`
  )
}

export async function moveGameFiles(
  gameInfo: GameInfo,
  newInstallPath: string,
  logPrefix: LogPrefix
) {
  logInfo(`Moving ${gameInfo.title} to ${newInstallPath}`, logPrefix)
  const move = isWindows ? moveOnWindows : moveOnUnix
  const result = await move(newInstallPath, gameInfo)
  if (result.status === 'error') {
    logError(
      ['Error moving', gameInfo.title, 'to', newInstallPath, result.error],
      logPrefix
    )
  }
  return result
}

const readNumber = (data: string, pattern: RegExp) => {
  const value = Number(data.match(pattern)?.[1])
  return Number.isNaN(value) ? undefined : value
}

/**
 * Collects the progress lines of a store's command line tool, and sends them
 * to the interface each time all values are known
 */
export class DownloadProgress {
  private progress: InstallProgress = { bytes: undefined, eta: '' }

  constructor(
    private readonly appName: string,
    private readonly runner: Runner,
    private readonly logPrefix: LogPrefix
  ) {}

  read(
    status: 'installing' | 'updating',
    data: string,
    title: () => string,
    percentOf?: (bytes: number) => number | undefined
  ) {
    const progress = this.progress
    progress.eta ||= data.match(/ETA: (\d\d:\d\d:\d\d)/m)?.[1] ?? ''
    progress.bytes ??= readNumber(data, /Downloaded: (\S+) MiB/m)
    progress.downSpeed ||= readNumber(data, /Download\t- (\S+.) MiB/m)
    progress.diskSpeed ||= readNumber(data, /Disk\t- (\S+.) MiB/m)
    if (!percentOf) {
      progress.percent ||= readNumber(data, /Progress: (\d+\.\d+) /m)
    } else if (progress.bytes !== undefined) {
      progress.percent = percentOf(progress.bytes)
    }

    const { percent, bytes, eta, downSpeed, diskSpeed } = progress
    if (
      !eta ||
      [percent, bytes, downSpeed, diskSpeed].some(
        (value) => value === undefined
      )
    ) {
      return
    }

    logInfo(
      [
        `Progress for ${title()}:`,
        `${percent}%/${bytes}/${eta}`,
        `Down: ${downSpeed}MB/s / Disk: ${diskSpeed}MB/s`
      ],
      this.logPrefix
    )
    sendProgressUpdate({
      appName: this.appName,
      runner: this.runner,
      status,
      progress
    })
    this.progress = { bytes: undefined, eta: '' }
  }
}

/**
 * The part of a launch which is the same for all command line tools: checks,
 * environment, wrappers and Wine. Returns undefined if the launch was aborted.
 */
export async function prepareStoreLaunch(
  game: Game,
  appName: string,
  runner: Runner,
  logWriter: LogWriter
) {
  const gameSettings = await game.getSettings()
  const gameInfo = game.getGameInfo()
  const isNative = game.isNative()

  const prepared = await prepareLaunch(
    gameSettings,
    logWriter,
    gameInfo,
    isNative
  )
  const { rpcClient, steamRuntime, offlineMode } = prepared

  const abort = (reason?: string) => {
    logWriter.logError(['Launch aborted:', reason])
    launchCleanup(rpcClient)
    if (reason) {
      showDialogBoxModalAuto({
        title: i18next.t('box.error.launchAborted', 'Launch aborted'),
        message: reason,
        type: 'ERROR'
      })
    }
    return undefined
  }

  if (!prepared.success) return abort(prepared.failureReason)

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...setupWrapperEnvVars({ appName, appRunner: runner }),
    ...(isWindows && runner !== 'legendary'
      ? {}
      : setupEnvVars(gameSettings, gameInfo.install.install_path)),
    ...getKnownFixesEnvVariables(appName, runner)
  }

  const wrappers = setupWrappers(
    gameSettings,
    prepared.mangoHudCommand,
    prepared.gameModeBin,
    prepared.gameScopeCommand,
    // Zoom starts its Wine games with runWineCommand, which adds umu itself
    steamRuntime?.length && (isNative || runner !== 'zoom')
      ? [...steamRuntime]
      : undefined
  )

  if (!isNative) {
    const wine = await prepareWineLaunch(game, logWriter)
    if (!wine.success) return abort(wine.failureReason)
    Object.assign(env, wine.envVars)

    if (await isUmuSupported(gameSettings)) {
      const gameId =
        gameSettings.umuGameId?.trim() || (await getUmuId(appName, runner))
      if (gameId) env.GAMEID = gameId
    }
  }

  return {
    gameSettings,
    gameInfo,
    isNative,
    rpcClient,
    offlineMode,
    env,
    wrappers
  }
}

type BrowserGameOptions = {
  browserUrl: string
  abortId: string
  customUserAgent?: string
  launchFullScreen?: boolean
}

const openNewBrowserGameWindow = async ({
  browserUrl,
  abortId,
  customUserAgent,
  launchFullScreen
}: BrowserGameOptions): Promise<boolean> => {
  const hostname = new URL(browserUrl).hostname

  return new Promise((res) => {
    const browserGame = new BrowserWindow({
      icon: windowIcon,
      fullscreen: launchFullScreen ?? false,
      autoHideMenuBar: true,
      webPreferences: {
        partition: `persist:${hostname}`,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false
      }
    })

    // Remote web apps should never be able to open arbitrary native windows or
    // request sensitive permissions. Login popups are kept inside Electron so
    // that the session (and therefore the login) is shared with the app.
    browserGame.webContents.setWindowOpenHandler(({ url }) => {
      if (!/^https?:\/\//i.test(url)) {
        return { action: 'deny' }
      }
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          webPreferences: {
            partition: `persist:${hostname}`,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
          }
        }
      }
    })

    const allowedPermissions = new Set([
      'fullscreen',
      'pointerLock',
      'clipboard-sanitized-write'
    ])
    browserGame.webContents.session.setPermissionRequestHandler(
      (_contents, permission, callback) => {
        callback(allowedPermissions.has(permission))
      }
    )
    browserGame.webContents.session.setPermissionCheckHandler(
      (_contents, permission) => allowedPermissions.has(permission)
    )

    browserGame.setMenu(
      Menu.buildFromTemplate([
        { role: 'close' },
        { role: 'reload' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' }
      ])
    )

    const defaultUserAgent =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36'
    browserGame.webContents.userAgent = customUserAgent ?? defaultUserAgent

    browserGame.menuBarVisible = false
    browserGame.loadURL(browserUrl)
    browserGame.on('ready-to-show', () => browserGame.show())

    const abortController = createAbortController(abortId)

    abortController.signal.addEventListener('abort', () => {
      browserGame.close()
    })

    browserGame.webContents.on('will-prevent-unload', (event) => {
      const choice = dialog.showMessageBoxSync(browserGame, {
        type: 'question',
        buttons: ['Yes', 'No'],
        title: i18next.t(
          'box.warning.sideload.confirmExit.title',
          'Are you sure you want to quit?'
        ),
        message: i18next.t(
          'box.warning.sideload.confirmExit.message',
          'Any unsaved progress might be lost'
        ),
        defaultId: 0,
        cancelId: 1
      })
      const leave = choice === 0
      if (leave) {
        event.preventDefault()
      }
    })

    browserGame.on('closed', () => {
      deleteAbortController(abortId)
      res(true)
    })
  })
}

export async function launchGame(
  game: Game,
  logWriter: LogWriter,
  args: string[] = []
): Promise<boolean> {
  const gameInfo = game.getGameInfo()
  const appName = gameInfo.app_name
  const runner = gameInfo.runner

  let {
    install: { executable }
  } = gameInfo

  const { browserUrl, customUserAgent, launchFullScreen, launchUrl } = gameInfo

  const { targetExe } = await GameConfig.get(appName).getSettings()
  if (targetExe) executable = targetExe

  if (browserUrl) {
    sendGameStatusUpdate({
      appName,
      runner: gameInfo.runner,
      status: 'playing'
    })

    try {
      return await openNewBrowserGameWindow({
        browserUrl,
        abortId: appName,
        customUserAgent,
        launchFullScreen
      })
    } finally {
      sendGameStatusUpdate({
        appName,
        runner: gameInfo.runner,
        status: 'done'
      })
    }
  }

  // Scanned store games can be launched through the store client via its URL
  // protocol, but an executable (including one chosen while editing the game)
  // takes precedence so edits are respected.
  if (launchUrl && !executable) {
    logInfo(
      `launching ${appName} through protocol: ${launchUrl}`,
      LogPrefix.Backend
    )
    if (isWindows) {
      await shell.openExternal(launchUrl)
      return true
    }

    const gameSettings = await getAppSettings(appName)
    await runWineCommand({
      gameSettings,
      commandParts: ['start', launchUrl],
      wait: false,
      protonVerb: 'run'
    })
    return true
  }

  const preset =
    runner === 'sideload' && gameInfo.presetId
      ? getSideloadPreset(gameInfo.presetId)
      : undefined
  const presetLaunchArgs = preset
    ? getSideloadPresetLaunchArgs(preset, process.platform)
    : []
  const presetLaunchEnv = preset ? getSideloadPresetLaunchEnv(preset) : {}

  const gameSettings = await getAppSettings(appName)
  const { launcherArgs } = gameSettings
  const extraArgs = [
    ...shlex.split(launcherArgs ?? ''),
    ...presetLaunchArgs,
    ...args
  ]
  const extraArgsJoined = extraArgs.join(' ')

  if (executable) {
    const isNative = game.isNative()
    const {
      success: launchPrepSuccess,
      failureReason: launchPrepFailReason,
      rpcClient,
      mangoHudCommand,
      gameScopeCommand,
      gameModeBin,
      steamRuntime
    } = await prepareLaunch(gameSettings, logWriter, gameInfo, isNative)

    if (!launchPrepSuccess) {
      logWriter.logError(['Launch aborted:', launchPrepFailReason])
      launchCleanup(rpcClient)
      showDialogBoxModalAuto({
        title: i18next.t('box.error.launchAborted', 'Launch aborted'),
        message: launchPrepFailReason!,
        type: 'ERROR'
      })
      return false
    }

    if (!isNative) {
      await prepareWineLaunch(game, logWriter)
    }

    const wrappers = setupWrappers(
      gameSettings,
      mangoHudCommand,
      gameModeBin,
      gameScopeCommand,
      // `steamRuntime` is the path to umu if the Steam runtime option is
      // enabled. If we are running a game with Wine, we end up calling
      // `runWineCommand` below. That function automatically adds an umu wrapper
      // for us. If we thus add umu here again, we'd end up running umu inside
      // umu, which won't go well. So, only add the wrapper here if we're
      // running a native game
      isNative && steamRuntime?.length ? [...steamRuntime] : undefined
    )

    const env = {
      ...setupWrapperEnvVars({ appName, appRunner: runner }),
      ...setupEnvVars(gameSettings, gameInfo.install.install_path),
      ...getKnownFixesEnvVariables(appName, runner)
    }

    sendGameStatusUpdate({
      appName,
      runner: gameInfo.runner,
      status: 'playing'
    })

    // Native
    if (isNative) {
      logInfo(
        `launching native sideloaded game: ${executable} ${extraArgsJoined}`,
        LogPrefix.Backend
      )

      try {
        await access(executable, FS_CONSTANTS.X_OK)
      } catch {
        logWarning(
          'File not executable, changing permissions temporarily',
          LogPrefix.Backend
        )
        // On Mac, it gives an error when changing the permissions of the file inside the app bundle. But we need it for other executables like scripts.
        if (isLinux || (isMac && !executable.endsWith('.app'))) {
          await chmod(executable, 0o775)
        }
      }

      if (wrappers.length > 0) {
        extraArgs.unshift(...wrappers, executable)
        executable = extraArgs.shift()!
      }

      await callRunner(
        extraArgs,
        {
          name: runner,
          logPrefix: LogPrefix.Backend,
          bin: basename(executable),
          dir: dirname(executable)
        },
        {
          env,
          wrappers,
          // Lets Stop end the game and everything it started
          abortId: appName,
          waitForChildProcesses: true,
          logWriters: [logWriter],
          logMessagePrefix: LogPrefix.Backend
        }
      )

      launchCleanup(rpcClient)
      return true
    }

    logInfo(
      `launching non-native sideloaded: ${executable} ${extraArgsJoined}`,
      LogPrefix.Backend
    )

    await runWineCommand({
      commandParts: [executable, ...extraArgs],
      gameSettings,
      wait: true,
      protonVerb: 'waitforexitandrun',
      startFolder: dirname(executable),
      options: {
        wrappers,
        logWriters: [logWriter],
        env: { ...env, ...presetLaunchEnv },
        logMessagePrefix: LogPrefix.Backend
      }
    })

    launchCleanup(rpcClient)

    return true
  }
  return false
}
