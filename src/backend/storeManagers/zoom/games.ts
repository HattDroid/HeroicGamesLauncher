import {
  calculateEta,
  errorHandler,
  getFileSize,
  spawnAsync,
  sendGameStatusUpdate,
  sendProgressUpdate,
  shutdownWine,
  startWindowsProcess,
  moveGame
} from '../../utils'
import {
  createAbortController,
  deleteAbortController
} from '../../utils/aborthandler/aborthandler'
import { join, relative, dirname, basename, isAbsolute, sep } from 'node:path'
import * as fs from 'fs'
import axios from 'axios'
import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import {
  ExtraInfo,
  GameInfo,
  GameSettings,
  ExecResult,
  InstallArgs,
  InstalledInfo,
  LaunchOption,
  CloudSyncResult
} from 'common/types'
import { existsSync, rmSync } from 'graceful-fs'
import {
  logError,
  logInfo,
  LogPrefix,
  logWarning,
  createGameLogWriter,
  logDebug
} from 'backend/logger'
import { launchCleanup, callRunner, runWineCommand } from '../../launcher'
import {
  addShortcuts as addShortcutsUtil,
  removeShortcuts as removeShortcutsUtil
} from '../../shortcuts/shortcuts/shortcuts'
import { removeNonSteamGame } from '../../shortcuts/nonesteamgame/nonesteamgame'
import shlex from 'shlex'
import { ZoomInstallPlatform } from 'common/types/zoom'
import {
  applyLinuxGameFiles,
  missingInstallersError,
  resolveZoomInstallSelection
} from './helpers'
import {
  linuxInstallerPath,
  resolveCaseInsensitivePath,
  findBatchLauncher,
  parseBatchLauncher
} from './install'
import { ZoomFileGroups, zoomFilesBytes } from 'common/zoomFiles'
import {
  stoppedGameStatus,
  stopNeedsWineShutdown,
  stopNativeGame
} from './stop'
import { t } from 'i18next'
import { showDialogBoxModalAuto } from '../../dialog/dialog'
import { Game, InstallResult } from 'common/types/game_manager'
import { isLinux, isMac, isWindows } from 'backend/constants/environment'
import { libraryManagerMap } from '..'
import { getZoomScreenshots } from './screenshots'

import {
  getAppSettings,
  launchParameters,
  missingGameInfo,
  prepareStoreLaunch
} from '../storeManagerCommon/games'
import type LogWriter from 'backend/logger/log_writer'
import { readdir, rm, writeFile } from 'node:fs/promises'

/** All files with this ending in a folder and its subfolders, absolute */
async function findFiles(folder: string, ending: string): Promise<string[]> {
  try {
    const files = await readdir(folder, { recursive: true })
    return files
      .filter((file) => (sep + file).toLowerCase().endsWith(ending))
      .map((file) => join(folder, file))
  } catch (error) {
    logError(`Error reading ${folder}: ${error}`, LogPrefix.Zoom)
    return []
  }
}

const onlyLetters = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]/g, '')

export default class ZoomGame implements Game {
  private readonly id: string

  constructor(id: string) {
    this.id = id
  }

  private get library() {
    return libraryManagerMap['zoom']
  }

  async getExtraInfo(): Promise<ExtraInfo> {
    return {
      about: { description: '', shortDescription: '' },
      reqs: [],
      screenshots: await getZoomScreenshots(this.id, this.getGameInfo().title)
    }
  }

  getGameInfo(): GameInfo {
    return (
      this.library.getGameInfo(this.id) ??
      missingGameInfo(this.id, 'zoom', LogPrefix.Zoom)
    )
  }

  async getSettings(): Promise<GameSettings> {
    return getAppSettings(this.id)
  }

  async importGame(): Promise<ExecResult> {
    logWarning(
      `Import game not fully implemented for Zoom: ${this.id}`,
      LogPrefix.Zoom
    )
    return { stdout: '', stderr: 'Import not fully implemented' }
  }

  async install({
    path,
    platformToInstall,
    installLanguage,
    zoomFileIds
  }: InstallArgs): Promise<InstallResult> {
    logInfo(
      `Installing ${this.id} to ${path} for platform ${platformToInstall}`,
      LogPrefix.Zoom
    )
    const gameInfo = this.getGameInfo()
    if (!gameInfo.folder_name) {
      logError(`Game info not found for ${this.id}`, LogPrefix.Zoom)
      return { status: 'error', error: 'Game info not found' }
    }

    const installPlatform =
      platformToInstall.toLowerCase() as ZoomInstallPlatform
    let finalInstallPlatform = installPlatform

    let files: ZoomFileGroups
    try {
      files = await this.library.getFiles(this.id, installPlatform)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      logError([`File lookup failed for ${this.id}:`, message], LogPrefix.Zoom)
      return { status: 'error', error: message }
    }

    if (!files.game.length && !files.extras.length) {
      const error = missingInstallersError(installPlatform)
      logError(`${error} (${this.id})`, LogPrefix.Zoom)
      return { status: 'error', error }
    }

    const selectionResult = resolveZoomInstallSelection(
      files,
      zoomFileIds,
      t('zoom.collections.selectOne')
    )
    if ('error' in selectionResult) {
      logError(`${selectionResult.error} (${this.id})`, LogPrefix.Zoom)
      return { status: 'error', error: selectionResult.error }
    }

    const { selection, ids: selectedFileIds } = selectionResult
    const selectedFiles = [...selection.game, ...selection.extras]

    const installPath = join(path, gameInfo.folder_name)
    const downloadRoot = join(path, '.zoom-download')
    const infFilePath = join(downloadRoot, 'zoom_installer.inf')

    let totalSize = zoomFilesBytes(selectedFiles)
    let downloaded = 0
    const { signal } = createAbortController(this.id)
    fs.mkdirSync(downloadRoot, { recursive: true })

    for (const file of selectedFiles) {
      const downloadPath = join(downloadRoot, file.filename)

      // Download the file
      logInfo(`Downloading ${file.name} to ${downloadPath}`, LogPrefix.Zoom)

      if (!existsSync(downloadPath)) {
        try {
          const url =
            file.url ||
            (await this.library.getDownloadUrl(file.id))
          const response = await axios.get(url, {
            responseType: 'stream',
            signal,
            onDownloadProgress: ({ loaded, rate = 0 }) => {
              const done = downloaded + loaded
              sendProgressUpdate({
                appName: this.id,
                runner: 'zoom',
                status: 'installing',
                progress: {
                  bytes: Math.round(done / 1024 / 1024),
                  percent: totalSize
                    ? Math.min(Math.round((done * 100) / totalSize), 100)
                    : 0,
                  eta: calculateEta(done, rate, totalSize) ?? '',
                  downSpeed: Number((rate / 1024 / 1024).toFixed(2))
                }
              })
            }
          })

          // Download beside the target and rename only when complete, so a
          // dropped connection cannot leave a truncated file that the next
          // attempt would trust as already downloaded.
          const partialPath = `${downloadPath}.partial`
          await pipeline(response.data, createWriteStream(partialPath), {
            signal
          })
          await fs.promises.rename(partialPath, downloadPath)
          logInfo(`Downloaded ${file.name} to ${downloadPath}`, LogPrefix.Zoom)

          downloaded = downloaded + file.total_size
        } catch (error) {
          await fs.promises
            .rm(`${downloadPath}.partial`, { force: true })
            .catch(() => {
              // The original failure is the one worth reporting.
            })
          if (signal.aborted) {
            deleteAbortController(this.id)
            return { status: 'abort' }
          }

          if (selection.extras.some((extra) => extra.id === file.id)) {
            logWarning(
              [`Failed to download extra ${file.name}:`, error],
              LogPrefix.Zoom
            )
            totalSize -= file.total_size
            continue
          }

          logError(['Failed to download file:', error], LogPrefix.Zoom)
          deleteAbortController(this.id)
          return {
            status: 'error',
            error: `Failed to download ${file.name}: ${error}`
          }
        }
      } else {
        downloaded = downloaded + file.total_size
        logDebug(`File already exists ${downloadPath}, skipping`)
      }
    }
    deleteAbortController(this.id)

    // Execute the selected game files in the order the API lists them
    let installResult: ExecResult = { stdout: '', stderr: '' }
    let confFilesBefore: string[] = []
    let executable: string = ''

    if (installPlatform === 'linux') {
      fs.mkdirSync(installPath, { recursive: true })
      const linuxResult = await applyLinuxGameFiles(
        selection.game,
        installPath,
        async (file) => {
          const downloadPath = linuxInstallerPath(downloadRoot, file.filename)

          if (downloadPath.endsWith('.tar.xz')) {
            logInfo(`Extracting ${downloadPath}...`, LogPrefix.Zoom)
            return spawnAsync('tar', ['-xf', downloadPath, '-C', installPath])
          }

          await fs.promises.chmod(downloadPath, '755')
          return spawnAsync(downloadPath, [], { cwd: installPath })
        },
        (message) => logInfo(message, LogPrefix.Zoom)
      )

      if (linuxResult.error) {
        return {
          status: 'error',
          error: `Installer execution failed: ${linuxResult.error}`
        }
      }

      executable = linuxResult.executable ?? ''
      if (!executable) {
        const error =
          'Could not find start.sh after installing the selected files'
        logError(error, LogPrefix.Zoom)
        return { status: 'error', error }
      }
    } else {
      // windows

      const gameSettings = await this.getSettings()
      await writeFile(
        infFilePath,
        `[Setup]\nLang=english\nDisableWelcomePage=yes\nDisableDirPage=yes\nDisableProgramGroupPage=yes\nDisableReadyPage=yes\n`,
        { encoding: 'utf8' }
      )

      if (fs.existsSync(installPath)) {
        confFilesBefore = await findFiles(installPath, '.conf')
      } else {
        fs.mkdirSync(installPath, { recursive: true })
      }

      for (const file of selection.game) {
        if (!file.filename.endsWith('.exe')) {
          continue
        }

        const installerPath = join(downloadRoot, file.filename)
        logInfo(`Executing installer: ${installerPath}`, LogPrefix.Zoom)

        const installerArgs = ['/NORESTART', '/NOICONS', '/SP-']
        if (isWindows) {
          const { code, stdout, stderr } = await startWindowsProcess(
            installerPath,
            [
              ...installerArgs,
              `/DIR=${installPath}`,
              `/LOADINF=${infFilePath}`,
              `/LOG=${join(downloadRoot, 'zoom_installer.log')}`
            ]
          )
          installResult = {
            stdout,
            stderr,
            error: code ? stderr || `exit code ${code}` : undefined
          }
          if (installResult.error) break
          continue
        }

        installResult = await runWineCommand({
          commandParts: [
            installerPath,
            ...installerArgs,
            `/DIR=Z:${installPath.replaceAll('/', '\\')}`,
            `/LOADINF=Z:${infFilePath.replaceAll('/', '\\')}`,
            '/LOG=C:\\zoom_installer.log'
          ],
          gameSettings,
          gameInstallPath: path,
          wait: true,
          options: {
            logMessagePrefix: `Installing ${this.id}`,
            logWriters: [await createGameLogWriter(this.id, 'zoom', 'install')],
            abortId: this.id
          }
        })

        if (installResult.error) {
          break
        }
      }
    }

    if (installResult.error) {
      logError(
        ['Installer execution failed:', installResult.error],
        LogPrefix.Zoom
      )
      return {
        status: 'error',
        error: `Installer execution failed: ${installResult.error}`
      }
    }

    // After successful installation, we need to determine the actual executable path
    let isDosbox = false
    let dosboxConf: string[] | undefined
    let finalExecutable = ''

    if (installPlatform === 'windows') {
      logInfo(`Searching for executable in ${installPath}`, LogPrefix.Zoom)

      const confFilesAfter = await findFiles(installPath, '.conf')
      const newConfFiles = confFilesAfter.filter(
        (f) => !confFilesBefore.includes(f)
      )

      if (newConfFiles.length > 0) {
        dosboxConf = newConfFiles
        const gameDirectory = dirname(newConfFiles[0])
        const dosboxExePath = (
          await findFiles(gameDirectory, `${sep}dosbox.exe`)
        ).at(0)
        if (dosboxExePath) {
          isDosbox = true
          if (isWindows) {
            finalExecutable = relative(installPath, dosboxExePath)
          } else {
            finalExecutable = 'dosbox'
            finalInstallPlatform = 'linux'
            if (gameDirectory !== installPath) {
              logInfo(
                `Copying DOSBox game files from ${gameDirectory} to ${installPath}`,
                LogPrefix.Zoom
              )
              await fs.promises.cp(gameDirectory, installPath, {
                recursive: true
              })
            }
            dosboxConf = newConfFiles.map((file) =>
              join(installPath, basename(file))
            )
          }
        }
      }

      if (!isDosbox) {
        // DOS/ScummVM packages ship .bat launchers (often with the game id as
        // an argument). Running the raw scummvm.exe opens the launcher instead
        // of the game, so prefer a top-level batch launcher when present.
        // Native Windows spawns the stored executable directly, so a .bat
        // there would only break the launch. The launcher preference is for
        // games running through Wine.
        let launcher: string | undefined
        if (!this.isNative()) {
          try {
            launcher = findBatchLauncher(installPath)
          } catch (error) {
            logError(`Error reading install dir: ${error}`, LogPrefix.Zoom)
          }
        }

        if (launcher) {
          finalExecutable = launcher
          logInfo(`Using launcher: ${launcher}`, LogPrefix.Zoom)
        } else {
          const exes = (await findFiles(installPath, '.exe'))
            .map((file) => relative(installPath, file))
            .filter((name) => !/setup|unins|redist/i.test(name))
          const sizeOf = (exe: string) => fs.statSync(join(installPath, exe)).size

          // The one with the name of the game, or else the largest
          finalExecutable =
            exes.find((exe) =>
              onlyLetters(exe).includes(onlyLetters(gameInfo.title))
            ) ??
            exes.toSorted((a, b) => sizeOf(b) - sizeOf(a)).at(0) ??
            ''
        }
      }
    } else {
      finalExecutable = executable
    }

    // Extras are not installers: keep them next to the game files
    if (selection.extras.length) {
      const extrasDir = join(installPath, 'extras')
      await fs.promises.mkdir(extrasDir, { recursive: true })

      for (const extra of selection.extras) {
        const source = join(downloadRoot, extra.filename)
        if (existsSync(source)) {
          await fs.promises.copyFile(source, join(extrasDir, extra.filename))
        }
      }
    }

    this.library.saveInstalledFileIds(
      this.id,
      installPlatform,
      selectedFileIds
    )

    await rm(downloadRoot, { recursive: true, force: true })
    if (!finalExecutable) {
      logError(['Could not find executable for', this.id], LogPrefix.Zoom)
      showDialogBoxModalAuto({
        title: t('box.error.executableNotFound'),
        message: t('box.error.executableNotFoundMessage'),
        type: 'ERROR'
      })
    }

    const installedData: InstalledInfo = {
      platform: finalInstallPlatform,
      executable: finalExecutable,
      install_path: installPath,
      isDosbox,
      dosboxConf,
      install_size: getFileSize(totalSize), // This might need to be the actual installed size, not just installer size
      install_size_bytes: totalSize,
      is_dlc: false,
      version: '1.0', // Placeholder, ideally extracted from installer or API
      appName: this.id,
      installedDLCs: [],
      language: installLanguage,
      versionEtag: '',
      buildId: '',
      pinnedVersion: false
    }
    this.library.setInstalled(this.id, installedData)

    logInfo(`Installation of ${this.id} completed.`, LogPrefix.Zoom)
    return { status: 'done' }
  }

  isNative(): boolean {
    const { platform } = this.getGameInfo().install
    return (
      isWindows ||
      (isMac && platform === 'osx') ||
      (isLinux && platform === 'linux')
    )
  }

  async addShortcuts(fromMenu?: boolean) {
    return addShortcutsUtil(this, fromMenu)
  }

  async removeShortcuts() {
    return removeShortcutsUtil(this)
  }

  async launch(
    logWriter: LogWriter,
    launchArguments?: LaunchOption,
    args: string[] = []
  ): Promise<boolean> {
    const gameSettings = await this.getSettings()
    const gameInfo = this.getGameInfo()
    const { install, title } = gameInfo
    const { install_path: installPath } = install
    const installedExecutable = gameSettings.targetExe || install.executable

    if (!installPath || !install.platform || !installedExecutable) {
      logError(`Missing install info for ${this.id}`, LogPrefix.Zoom)
      return false
    }

    if (!existsSync(installPath)) {
      errorHandler('appears to be deleted', this.id, 'zoom')
      return false
    }

    const prepared = await prepareStoreLaunch(this, this.id, 'zoom', logWriter)
    if (!prepared) return false
    const { rpcClient, env, wrappers, isNative } = prepared

    const commandParts = [
      ...shlex.split(launchParameters(launchArguments)),
      ...shlex.split(gameSettings.launcherArgs ?? ''),
      ...args
    ]

    if (install.isDosbox) {
      commandParts.push(
        ...(install.dosboxConf ?? []).flatMap((conf) => ['-conf', conf])
      )
    }

    sendGameStatusUpdate({
      appName: this.id,
      runner: 'zoom',
      status: 'playing'
    })

    if (isNative) {
      const { error, abort } = await callRunner(
        commandParts,
        {
          name: 'zoom',
          logPrefix: LogPrefix.Zoom,
          bin: installedExecutable,
          // On Linux and macOS, DOSBox games use the one of the system
          dir:
            isAbsolute(installedExecutable) ||
            (install.isDosbox && !isWindows)
              ? undefined
              : installPath
        },
        {
          env,
          wrappers,
          logMessagePrefix: `Launching ${title}`,
          logWriters: [logWriter],
          abortId: this.id,
          waitForChildProcesses: true,
          cwd: installPath
        }
      )

      launchCleanup(rpcClient)

      if (abort) {
        return true
      }

      if (error) {
        logError(['Error launching game:', error], LogPrefix.Zoom)
      }

      return !error
    } else {
      let executable = installedExecutable
      let batchArgs: string[] = []
      let batchFolder: string | undefined

      // Installs made before the launcher preference stored scummvm.exe
      // directly; prefer the packaged .bat launcher when one exists.
      if (
        !gameSettings.targetExe &&
        /scummvm(\.exe)?$/i.test(basename(executable))
      ) {
        try {
          const launcher = findBatchLauncher(installPath)
          if (launcher) {
            executable = launcher
          }
        } catch (error) {
          logWarning(`Could not read launchers: ${error}`, LogPrefix.Zoom)
        }
      }

      // Archives sometimes ship a launcher whose case does not match the
      // extracted folders (ScummVM/ vs scummvm/). Resolve it before any path
      // is used as cwd; Linux lookups are case-sensitive.
      if (!isAbsolute(executable)) {
        executable =
          resolveCaseInsensitivePath(
            installPath,
            executable
          ) ?? executable
      }

      // Batch launchers contain spaces and quote their own arguments, so
      // parse them and run the real target instead of going through cmd. The
      // batch folder stays the working directory, matching cmd semantics for
      // relative paths passed by the launcher.
      if (executable.toLowerCase().endsWith('.bat')) {
        const launcherPath = isAbsolute(executable)
          ? executable
          : join(installPath, executable)
        batchFolder = dirname(launcherPath)
        try {
          const content = await fs.promises.readFile(launcherPath, 'utf8')
          const parsed = parseBatchLauncher(content)
          if (parsed) {
            executable = isAbsolute(parsed.executable)
              ? parsed.executable
              : (resolveCaseInsensitivePath(
                  installPath,
                  parsed.executable
                ) ?? parsed.executable)
            batchArgs = parsed.args
          } else {
            logWarning(
              'Could not parse the batch launcher, running it directly',
              LogPrefix.Zoom
            )
          }
        } catch (error) {
          logWarning(`Could not read launcher: ${error}`, LogPrefix.Zoom)
        }
      }
      const startFolder =
        batchFolder ??
        (isAbsolute(executable)
          ? dirname(executable)
          : dirname(join(installPath, executable)))

      // A parsed launcher keeps its relative path so subfolders resolve. An
      // unparsed batch is handed to Wine as-is, never through cmd.
      const executableParts = batchFolder
        ? [executable, ...batchArgs, ...commandParts]
        : [basename(executable), ...commandParts]

      const result = await runWineCommand({
        commandParts: executableParts,
        gameSettings,
        gameInstallPath: installPath,
        installFolderName: gameInfo.folder_name,
        protonVerb: 'waitforexitandrun',
        startFolder,
        options: {
          env,
          wrappers,
          logMessagePrefix: `Launching ${title}`,
          logWriters: [logWriter],
          abortId: this.id
        }
      })

      const hasError = result.code !== 0 && result.stderr

      if (hasError) {
        logError(['Error launching game:', result.stderr], LogPrefix.Zoom)
      }

      launchCleanup(rpcClient)

      return !hasError
    }
  }

  async moveInstall(newInstallPath: string): Promise<InstallResult> {
    const moveResult = await moveGame(newInstallPath, this.getGameInfo())
    if (moveResult.status === 'error') return moveResult

    await this.library.changeGameInstallPath(
      this.id,
      moveResult.installPath
    )
    return { status: 'done' }
  }

  async repair(): Promise<ExecResult> {
    logWarning(`Repair not implemented for Zoom: ${this.id}`, LogPrefix.Zoom)
    return { stdout: '', stderr: 'Repair not implemented' }
  }

  async syncSaves(): Promise<CloudSyncResult> {
    logWarning(
      `Sync saves not implemented for Zoom: ${this.id}`,
      LogPrefix.Zoom
    )
    return {
      appName: this.id,
      runner: 'zoom',
      state: 'failed',
      reason: 'not-supported',
      output: 'Sync saves not implemented'
    }
  }

  async uninstall(): Promise<ExecResult> {
    const { is_installed, install } = this.getGameInfo()
    if (!is_installed) throw Error("Game isn't installed")
    logInfo(['Removing', install.install_path], LogPrefix.Zoom)

    if (install.install_path) {
      rmSync(install.install_path, { recursive: true, force: true })
    }
    await removeShortcutsUtil(this)
    await removeNonSteamGame(this)
    this.library.setInstalled(this.id)
    return { stdout: 'Uninstalled', stderr: '' }
  }

  async update(): Promise<InstallResult> {
    logWarning(`Update not implemented for Zoom: ${this.id}`, LogPrefix.Zoom)
    return { status: 'error', error: 'Update not implemented' }
  }

  async forceUninstall(): Promise<void> {
    this.library.setInstalled(this.id)
  }

  async stop(): Promise<void> {
    logInfo(`Stopping ${this.id}`, LogPrefix.Zoom)
    if (stopNeedsWineShutdown(this.isNative())) {
      try {
        await shutdownWine(await this.getSettings())
      } catch (error) {
        logError(['Error shutting down Wine:', error], LogPrefix.Zoom)
      }
    } else if (isLinux) {
      const { executable, install_path: installPath } =
        this.getGameInfo().install
      if (executable && installPath) {
        const killed = stopNativeGame(executable, installPath)
        if (killed.length) {
          logInfo(
            `Stopped ${killed.length} native process(es) for ${this.id}`,
            LogPrefix.Zoom
          )
        }
      }
    }

    sendGameStatusUpdate(stoppedGameStatus(this.id))
  }

  async isGameAvailable(): Promise<boolean> {
    const { is_installed, install } = this.getGameInfo()
    return Boolean(
      is_installed && install.install_path && existsSync(install.install_path)
    )
  }
}
