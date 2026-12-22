import { existsSync } from 'graceful-fs'
import path from 'node:path'
import { InstalledInfo, WineCommandArgs } from 'common/types'
import {
  checkWineBeforeLaunch,
  sendGameStatusUpdate,
  spawnAsync
} from '../../utils'
import { GameConfig } from '../../game_config'
import {
  getRunnerLogWriter,
  logError,
  logInfo,
  LogPrefix,
  logWarning
} from 'backend/logger'
import { getWinePath, runWineCommand, verifyWinePrefix } from '../../launcher'
import { libraryManagerMap } from '..'
import { readFile } from 'node:fs/promises'
import shlex from 'shlex'
import {
  GOGRedistManifest,
  GOGv1Manifest,
  GOGv2Manifest
} from 'common/types/gog'
import { gogdlConfigPath, gogRedistPath, gogSupportPath } from './constants'
import { isWindows } from 'backend/constants/environment'

/*
 * Automatially executes command properly according to operating system
 *  on Windows pre-appends powershell command to spawn UAC prompt
 */
async function runSetupCommand(wineArgs: WineCommandArgs) {
  if (isWindows) {
    const [exe, ...args] = wineArgs.commandParts
    const quote = (argument: string) =>
      argument.includes(' ') ? `"\`"${argument}\`""` : `"${argument}"`
    return spawnAsync(
      'powershell',
      [
        '-NoProfile',
        'Start-Process',
        '-FilePath',
        exe,
        '-Verb',
        'RunAs',
        '-Wait',
        '-ArgumentList',
        // TODO: Verify how Powershell will handle those
        args.map(quote).join(',')
      ],
      { cwd: wineArgs.startFolder }
    )
  }
  return runWineCommand(wineArgs)
}

/**
 * Handles setup instructions like create folders, move files, run exe, create registry entry etc...
 * For Galaxy games only (Windows)
 * As long as wine menu builder is disabled we shouldn't have trash application
 * menu entries
 * @param appName
 * @param installInfo Allows passing install instructions directly
 */
async function setup(
  appName: string,
  installInfo?: InstalledInfo,
  installRedist = true
): Promise<void> {
  const gameInfo = libraryManagerMap['gog'].getGameInfo(appName)
  if (installInfo && gameInfo) {
    gameInfo.install = installInfo
  }
  if (!gameInfo || gameInfo.install.platform !== 'windows') {
    return
  }

  const gameSettings = GameConfig.get(appName).config
  if (!isWindows) {
    const logWriter = getRunnerLogWriter('gog')
    const isWineOkToLaunch = await checkWineBeforeLaunch(
      gameInfo,
      gameSettings,
      logWriter
    )

    if (!isWineOkToLaunch) {
      logError(
        `Was not possible to run setup using ${gameSettings.wineVersion.name}`,
        LogPrefix.Backend
      )
      return
    }
    // Make sure prefix is initalized correctly
    await verifyWinePrefix(gameSettings)
  }

  // Read game manifest
  const manifestPath = path.join(gogdlConfigPath, 'manifests', appName)

  if (!existsSync(manifestPath)) {
    logWarning(
      [
        'SETUP: no manifest for',
        gameInfo.title,
        "unable to continue setup, this shouldn't cause much issues with modern games, but some older titles may need special registry keys"
      ],
      LogPrefix.Gog
    )
    return
  }

  const manifestDataRaw = await readFile(manifestPath, { encoding: 'utf8' })

  let manifestData: GOGv1Manifest | GOGv2Manifest
  try {
    manifestData = JSON.parse(manifestDataRaw)
  } catch (e) {
    logError(['SETUP: Failed to parse game manifest', e], LogPrefix.Gog)
    return
  }

  const { install } = gameInfo
  const installLanguage = install.language?.split('-')[0]
  const lang =
    installLanguage &&
    new Intl.DisplayNames(['en'], { type: 'language' }).of(installLanguage)

  const dependencies = new Set(
    manifestData.version === 1
      ? manifestData.product.depots.flatMap((depot) =>
          'redist' in depot ? [depot.redist] : []
        )
      : (manifestData.dependencies ?? [])
  )

  const supportDir = path.join(gogSupportPath, appName)
  let gameSupportDir = supportDir // This doesn't need to exist, scriptinterpreter.exe will handle it gracefully
  let gameDirectoryPath = install.install_path!

  // When there is no scummvm in dependencies, proceed with windows paths
  if (
    !isWindows &&
    ![...dependencies].some((dep) => dep.toLowerCase() === 'scummvm')
  ) {
    const toWindowsPath = async (unixPath: string) =>
      getWinePath({ path: unixPath, gameSettings, variant: 'win' })
    gameSupportDir = await toWindowsPath(gameSupportDir)
    gameDirectoryPath = await toWindowsPath(gameDirectoryPath)
  }

  const sendRedistStatus = (context: string) =>
    sendGameStatusUpdate({ appName, runner: 'gog', status: 'redist', context })

  const runCommand = async (commandParts: string[], startFolder?: string) =>
    runSetupCommand({
      commandParts,
      gameSettings,
      wait: false,
      protonVerb: 'run',
      gameInstallPath: install.install_path,
      // The prefix was checked above
      skipPrefixCheckIKnowWhatImDoing: true,
      startFolder: startFolder ?? install.install_path
    })

  const runInstallScript = async (
    executable: string,
    productId: string,
    language: string,
    buildId: string | number | undefined,
    extraArgs: string[] = []
  ) =>
    runCommand([
      executable,
      '/VERYSILENT',
      `/DIR=${gameDirectoryPath}`,
      `/Language=${language}`,
      `/LANG=${language}`,
      `/ProductId=${productId}`,
      `/galaxyclient`,
      `/buildId=${buildId}`,
      `/versionName=${install.version}`,
      ...extraArgs,
      '/nodesktopshorctut', // YES THEY MADE A TYPO
      '/nodesktopshortcut'
    ])

  sendRedistStatus('GOG')
  if (manifestData.version === 1) {
    const { support_commands, timestamp } = manifestData.product
    const commands = existsSync(supportDir) ? (support_commands ?? []) : []
    for (const { languages, gameID, executable } of commands) {
      if (
        !languages.includes(install.language ?? 'English') &&
        !languages.includes('Neutral')
      ) {
        continue
      }
      await runInstallScript(
        path.join(supportDir, gameID, executable),
        gameID,
        (lang || 'English').toLowerCase(),
        timestamp
      )
    }
  } else {
    const products = manifestData.products.filter(
      ({ productId }) =>
        productId === appName || install.installedDLCs?.includes(productId)
    )
    const langCode = `/lang-code=${install.language || 'en-US'}`
    const isiPath = path.join(
      gogRedistPath,
      '__redist/ISI/scriptinterpreter.exe'
    )
    if (!manifestData.scriptInterpreter) {
      for (const { productId, temp_executable } of products) {
        if (!temp_executable?.length) continue
        await runInstallScript(
          path.join(supportDir, productId, temp_executable),
          productId,
          (lang || 'English').toLowerCase(),
          install.buildId,
          [langCode]
        )
      }
    } else if (existsSync(isiPath)) {
      // Run scriptinterpreter for every installed product
      for (const { productId } of products) {
        await runInstallScript(
          isiPath,
          productId,
          lang || 'English',
          install.buildId,
          [langCode, `/supportDir=${gameSupportDir}`]
        )
      }
    } else {
      logError(
        [
          "Script interpreter couldn't be found",
          isiPath,
          'to try again restart Zero and',
          isWindows ? 'reinstall the game' : 'delete wine prefix of the game'
        ],
        LogPrefix.Gog
      )
    }
  }

  // Install redistributables according to redist manifest
  const gogRedistManifestPath = path.join(
    gogRedistPath,
    '.gogdl-redist-manifest'
  )

  if (existsSync(gogRedistManifestPath) && installRedist) {
    const gogRedistManifestDataRaw = await readFile(gogRedistManifestPath, {
      encoding: 'utf-8'
    })
    let gogRedistManifestData: GOGRedistManifest
    try {
      gogRedistManifestData = JSON.parse(gogRedistManifestDataRaw)
    } catch (e) {
      logError(['SETUP: Failed to parse redist manifest:', e], LogPrefix.Gog)
      return
    }

    for (const dep of dependencies) {
      const foundDep = gogRedistManifestData.depots.find(
        (depot) => depot.dependencyId === dep
      )
      if (!foundDep) {
        logWarning(['SETUP: Was not able to find redist data for', dep], LogPrefix.Gog)
        continue
      }

      if (!foundDep.executable.path.length) {
        logInfo(['SETUP: skipping redist', dep], LogPrefix.Gog)
        continue
      }

      const exePath = path.join(gogRedistPath, foundDep.executable.path)
      const commandParts = [
        exePath,
        ...shlex.split(foundDep.executable.arguments)
      ]

      // HACKS zone

      // Force hands-free setup for PHYSXLEGACY
      if (dep === 'PHYSXLEGACY') {
        commandParts.unshift('msiexec', '/i')
        commandParts.push('/qb')
      }

      logInfo(['SETUP: Installing redist', foundDep.readableName], LogPrefix.Gog)

      sendRedistStatus(foundDep.readableName)
      await runCommand(commandParts, gogRedistPath)
    }
  }

  logInfo('Setup: Finished', LogPrefix.Gog)
}

export default setup
