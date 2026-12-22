import {
  writeBuffer,
  parseBuffer,
  ShortcutEntry,
  ShortcutObject
} from 'steam-shortcut-editor'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
  readFileSync
} from 'graceful-fs'
import { dirname, join } from 'path'
import { getIcon } from '../utils'
import {
  prepareImagesForSteam,
  generateShortcutId,
  generateAppId,
  generateShortAppId,
  removeImagesFromSteam
} from './steamhelper'
import { app } from 'electron'
import { logError, logInfo, LogPrefix, logWarning } from 'backend/logger'
import i18next from 'i18next'
import { notify, showDialogBoxModalAuto } from '../../dialog/dialog'
import { GlobalConfig } from '../../config'
import { getWikiGameInfo } from 'backend/wiki_game_info/wiki_game_info'
import { tsStore } from 'backend/constants/key_value_stores'
import { userHome } from 'backend/constants/paths'
import {
  isAppImage,
  isFlatpak,
  isLinux,
  isSteamDeckGameMode,
  isWindows
} from 'backend/constants/environment'
import { searchForExecutableOnPath } from 'backend/utils/os/path'
import { isSteamRunning } from './steamProcess'
import {
  addNonSteamGameViaUrlHandler,
  removeSteamShortcutWrapper,
  steamShortcutWrapperPath
} from './steamUrlHandler'
import {
  addShortcutViaSteamClient,
  getSteamClientShortcuts,
  isSteamClientApiAvailable,
  removeShortcutViaSteamClient,
  setShortcutArtworkViaSteamClient,
  steamClientArtworkTypes
} from './steamClient'
import type { GameInfo } from 'common/types'
import type { Game } from 'common/types/game_manager'

interface ShortcutsResult {
  success: boolean
  errors: string[]
}

const getSteamPath = async () => {
  const { defaultSteamPath } = GlobalConfig.get().getSettings()
  return defaultSteamPath.replaceAll("'", '')
}

/**
 * Opens a error dialog in frontend with the error message
 * @param props
 */
function showErrorInFrontend(props: {
  gameTitle: string
  error: string
  adding: boolean
}) {
  const error = props.adding
    ? i18next.t('box.error.add.steam.body', {
        defaultValue:
          'Adding {{game}} to Steam failed with:{{newLine}} {{error}}',
        game: props.gameTitle,
        newLine: '\n',
        error: props.error,
        interpolation: { escapeValue: false }
      })
    : i18next.t('box.error.remove.steam.body', {
        defaultValue:
          'Removing {{game}} from Steam failed with:{{newLine}} {{error}}',
        game: props.gameTitle,
        newLine: '\n',
        error: props.error,
        interpolation: { escapeValue: false }
      })

  const title = props.adding
    ? i18next.t('box.error.add.steam.title', 'Error Adding Game to Steam')
    : i18next.t(
        'box.error.remove.steam.title',
        'Error removing game from Steam'
      )

  showDialogBoxModalAuto({ title, message: error, type: 'ERROR' })
}

type SteamMessage =
  | 'already'
  | 'added'
  | 'added-restart'
  | 'added-partly'
  | 'removed'
  | 'removed-restart'
  | 'removed-partly'

function notifyFrontend(kind: SteamMessage, game: string) {
  const messages: Record<SteamMessage, () => string> = {
    already: () =>
      i18next.t('notify.finished.add.steam.already', {
        defaultValue: '{{game}} is already added to Steam.',
        game
      }),
    added: () =>
      i18next.t('notify.finished.add.steam.success-no-restart', {
        defaultValue: '{{game}} was successfully added to Steam.',
        game
      }),
    'added-restart': () =>
      i18next.t('notify.finished.add.steam.success', {
        defaultValue:
          '{{game}} was successfully added to Steam. A restart of Steam is required for changes to take effect.',
        game
      }),
    'added-partly': () =>
      i18next.t('notify.finished.add.steam.corrupt', {
        defaultValue:
          '{{game}} could not be added to all found Steam users. See logs for more info. A restart of Steam is required for changes to take effect.',
        game
      }),
    removed: () =>
      i18next.t('notify.finished.remove.steam.success-no-restart', {
        defaultValue: '{{game}} was successfully removed from Steam.',
        game
      }),
    'removed-restart': () =>
      i18next.t('notify.finished.remove.steam.success', {
        defaultValue:
          '{{game}} was successfully removed from Steam. A restart of Steam is required for changes to take effect.',
        game
      }),
    'removed-partly': () =>
      i18next.t('notify.finished.remove.steam.corrupt', {
        defaultValue:
          '{{game}} could not be removed from all found Steam users. See logs for more info. A restart of Steam is required for changes to take effect.',
        game
      })
  }
  const title = kind.startsWith('removed')
    ? i18next.t('notify.finished.remove.steam.title', 'Removed from Steam')
    : i18next.t('notify.finished.add.steam.title', 'Added to Steam')

  notify({ body: messages[kind](), title })
}

/** Path of the icon, undefined when the game has none */
async function findIcon(gameInfo: GameInfo): Promise<string | undefined> {
  try {
    return await getIcon(gameInfo.app_name, gameInfo)
  } catch (error) {
    logWarning(
      [`Couldn't find a icon for ${gameInfo.title} with:`, error],
      LogPrefix.Shortcuts
    )
    return undefined
  }
}

async function findSteamID(game: Game) {
  const wikiInfo = await getWikiGameInfo(game)
  return wikiInfo?.pcgamingwiki?.steamID ?? wikiInfo?.gamesdb?.steamID
}

/**
 * Check if steam userdata folder exist and return them as a string list.
 * @param steamUserdataDir Path to userdata folder in steam compat folder.
 * @returns All userdata folders as string array and possible error
 */
function checkSteamUserDataDir(steamUserdataDir: string): {
  folders: string[]
  error?: string
} {
  if (!existsSync(steamUserdataDir)) {
    return {
      folders: [],
      error: `${steamUserdataDir} does not exist. Can't add/remove game to/from Steam!`
    }
  }
  const folders = readdirSync(steamUserdataDir, { withFileTypes: true })
    .filter((dirent) => dirent.isDirectory() && dirent.name !== 'ac')
    .map((dirent) => dirent.name)

  if (!folders.length) {
    return {
      folders: [],
      error: `${steamUserdataDir} does not contain a valid user directory!`
    }
  }

  return { folders }
}

/**
 * Reads the content of shortcuts.vdf and parse it into @see ShortcutObject via
 * steam-shortcut-editor
 * @param file Path to shortcuts.vdf
 * @returns @see Partial<ShortcutObject>
 */
function readShortcutFile(file: string): Partial<ShortcutObject> {
  const content = readFileSync(file)

  return parseBuffer(content, {
    autoConvertArrays: true,
    autoConvertBooleans: true,
    dateProperties: ['LastPlayTime']
  })
}

/**
 * Writes given object (@see ShortcutObject) into given shortcuts.vdf.
 * steam-shortcut-editor is used to parse the Object to steam binary layout.
 * @param file Path to shortcuts.vdf
 * @param object @see Partial<ShortcutObject>
 * @returns none
 */
function writeShortcutFile(
  file: string,
  object: Partial<ShortcutObject>
): string | undefined {
  const buffer = writeBuffer(object)
  const tmpFile = `${file}.tmp`
  try {
    writeFileSync(tmpFile, buffer)
    renameSync(tmpFile, file)
    return
  } catch (error) {
    try {
      rmSync(tmpFile, { force: true })
    } catch (cleanupError) {
      logWarning(
        [`Failed to clean up ${tmpFile} with:`, cleanupError],
        LogPrefix.Shortcuts
      )
    }
    return `${error}`
  }
}

/** Steam and other tools do not agree on the case of the property names */
function getProperty(entry: ShortcutEntry, name: string) {
  return Object.entries(entry).find(([key]) => key.toLowerCase() === name)?.[1]
}

/**
 * Check if a shortcut points to the given Zero game.
 * Only matches shortcuts created by Zero, identified by the heroic
 * launch url or by the .desktop wrapper, so shortcuts with the same
 * title created by other tools are never touched. Renaming the
 * shortcut in Steam does not break the detection.
 */
function matchesHeroicGame(
  shortcut: {
    launchOptions: string
    exe?: string
    shortcutPath?: string
  },
  gameInfo: { app_name: string; runner?: string }
): boolean {
  if (gameInfo.runner) {
    const wrapperPath = steamShortcutWrapperPath({
      app_name: gameInfo.app_name,
      runner: gameInfo.runner
    })
    if (
      shortcut.exe?.includes(wrapperPath) ||
      shortcut.shortcutPath?.includes(wrapperPath)
    ) {
      return true
    }
  }
  if (shortcut.launchOptions.includes('heroic://launch')) {
    return (
      shortcut.launchOptions.includes(
        `appName=${gameInfo.app_name}&runner=${gameInfo.runner}`
      ) ||
      shortcut.launchOptions.includes(`launch/${gameInfo.app_name}"`) ||
      shortcut.launchOptions.includes(
        `launch/${gameInfo.runner}/${gameInfo.app_name}"`
      )
    )
  }
  return false
}

function isHeroicShortcutForGame(
  entry: ShortcutEntry,
  gameInfo: { app_name: string; runner?: string }
): boolean {
  return matchesHeroicGame(
    {
      launchOptions: getProperty(entry, 'launchoptions') ?? '',
      exe: getProperty(entry, 'exe') ?? '',
      shortcutPath: getProperty(entry, 'shortcutpath') ?? ''
    },
    gameInfo
  )
}

/**
 * Builds the Exe, StartDir and LaunchOptions used for a Zero
 * shortcut entry, quoted the same way Steam stores them.
 */
async function buildShortcutEntryConfig(gameInfo: GameInfo): Promise<{
  exe: string
  startDir: string
  launchOptions: string
}> {
  const ourExePath = app.getPath('exe')
  let exe = `"${ourExePath}"`
  let startDir = `"${dirname(ourExePath)}"`
  if (isLinux && !ourExePath.toLowerCase().endsWith('heroic')) {
    // If we are on Linux and our executable path does not end with "heroic",
    // we are running on a distribution packaging Electron and Zero
    // separately (e.g. Arch Linux). Launching our executable alone will only
    // launch Electron, it will not know what to do (running Zero).
    // A proper workaround for this is not easy (we would have to pull out
    // launch-relevant parameters from our argv while also leaving temporary
    // parameters out). The best we can do here is search for an
    // `heroic` wrapper executable (which these types of packages make
    // available) and launch it
    const heroicWrapper = await searchForExecutableOnPath('heroic')
    if (heroicWrapper) {
      exe = `"${heroicWrapper}"`
      startDir = `"${dirname(heroicWrapper)}"`
    }
  }

  if (isFlatpak) {
    exe = `"flatpak"`
    startDir = `"${userHome}"`
  } else if (!isWindows && isAppImage) {
    exe = `"${process.env.APPIMAGE}"`
    startDir = `"${dirname(process.env.APPIMAGE!)}"`
  } else if (isWindows && process.env.PORTABLE_EXECUTABLE_FILE) {
    exe = `"${process.env.PORTABLE_EXECUTABLE_FILE}"`
    startDir = `"${process.env.PORTABLE_EXECUTABLE_DIR}"`
  }

  const launchOptions = [
    ...(isFlatpak ? ['run', 'com.heroicgameslauncher.hgl'] : []),
    '--no-gui',
    ...(isWindows ? [] : ['--no-sandbox']),
    `"heroic://launch?appName=${gameInfo.app_name}&runner=${gameInfo.runner}"`
  ].join(' ')

  return { exe, startDir, launchOptions }
}

/**
 * Creates the flag file that makes Steam expose its remote debugging
 * interface on the next start, so shortcuts can be managed while
 * Steam is running.
 */
function enableSteamClientApiOnNextStart(steamPath: string) {
  const flagFile = join(steamPath, '.cef-enable-remote-debugging')
  try {
    if (!existsSync(flagFile)) {
      writeFileSync(flagFile, '')
    }
  } catch (error) {
    logWarning(
      [`Failed to create ${flagFile} with:`, error],
      LogPrefix.Shortcuts
    )
  }
}

function showSteamRunningError(props: {
  steamPath: string
  gameTitle: string
  adding: boolean
}) {
  enableSteamClientApiOnNextStart(props.steamPath)

  const error = isSteamDeckGameMode
    ? i18next.t('box.error.steam.running-gamemode', {
        defaultValue:
          'A one-time Steam restart is required before Zero can manage Steam shortcuts on this device. Restart Steam and try again.'
      })
    : i18next.t('box.error.steam.running', {
        defaultValue:
          'Steam is running. Close Steam and try again, or restart Steam once to let Zero manage shortcuts while Steam is running.'
      })

  logError(
    `Can't ${props.adding ? 'add' : 'remove'} "${props.gameTitle}" ${
      props.adding ? 'to' : 'from'
    } Steam while Steam is running.`,
    LogPrefix.Shortcuts
  )
  showErrorInFrontend({
    gameTitle: props.gameTitle,
    error,
    adding: props.adding
  })
}

/**
 * Reads the shortcuts of a Steam user
 * @returns The errors when Steam's file is damaged
 */
function readValidShortcuts(
  file: string
): { shortcuts: ShortcutEntry[]; content: Partial<ShortcutObject> } | string[] {
  let content: Partial<ShortcutObject>
  try {
    content = readShortcutFile(file)
  } catch (error) {
    return [`${error}`]
  }
  if (!('shortcuts' in content)) {
    return ['Could not find entry "shortcuts"!']
  }
  const { shortcuts } = content
  if (!Array.isArray(shortcuts)) {
    return ['Entry "shortcuts" is not an array!']
  }
  const errors = shortcuts.flatMap((entry) =>
    ['AppName', 'Exe']
      .filter((name) => getProperty(entry, name.toLowerCase()) === undefined)
      .map((name) => `One of the game entries is missing the ${name} parameter!`)
  )
  return errors.length ? errors : { shortcuts, content }
}

const findShortcut = (
  shortcuts: ShortcutEntry[],
  gameInfo: { app_name: string; runner?: string }
) => shortcuts.findIndex((entry) => isHeroicShortcutForGame(entry, gameInfo))

/**
 * Derives the grid image ids used by Steam from the short app id
 * reported by the SteamClient API.
 */
function gridAppIDsFromShortAppId(shortAppId: number): {
  bigPictureAppID: string
  otherGridAppID: string
} {
  return {
    bigPictureAppID: String(
      (BigInt(shortAppId) << BigInt(32)) | BigInt(0x02000000)
    ),
    otherGridAppID: String(shortAppId)
  }
}

/**
 * Downloads the Steam grid images for a shortcut into every Steam
 * user config dir and returns the image paths of the last user.
 */
async function prepareImagesForAllUsers(props: {
  game: Game
  gameInfo: GameInfo
  steamUserdataDir: string
  appID: { bigPictureAppID: string; otherGridAppID: string }
}) {
  const steamID = await findSteamID(props.game)

  const { folders, error } = checkSteamUserDataDir(props.steamUserdataDir)
  if (error) {
    logWarning(error, LogPrefix.Shortcuts)
  }
  let images = undefined
  for (const folder of folders) {
    const configDir = join(props.steamUserdataDir, folder, 'config')
    if (!existsSync(configDir)) {
      continue
    }
    images = await prepareImagesForSteam({
      steamUserConfigDir: configDir,
      appID: props.appID,
      gameInfo: props.gameInfo,
      steamID
    })
  }
  return images
}

/**
 * Steam assigns its own id to shortcuts created through the
 * addnonsteamgame url handler and flushes shortcuts.vdf shortly after,
 * so the id can only be learned by polling the vdf until the wrapper
 * entry shows up.
 */
async function findWrapperShortcutAppId(
  steamUserdataDir: string,
  wrapperFile: string
): Promise<number | undefined> {
  const { folders } = checkSteamUserDataDir(steamUserdataDir)
  for (let attempt = 0; attempt < 20; attempt++) {
    for (const folder of folders) {
      const shortcutsFile = join(
        steamUserdataDir,
        folder,
        'config',
        'shortcuts.vdf'
      )
      if (!existsSync(shortcutsFile)) {
        continue
      }
      let entries: ShortcutEntry[]
      try {
        entries = readShortcutFile(shortcutsFile).shortcuts ?? []
      } catch (error) {
        logWarning(
          [`Failed to read ${shortcutsFile} while polling with:`, error],
          LogPrefix.Shortcuts
        )
        continue
      }
      const entry = entries.find(
        (shortcut) => getProperty(shortcut, 'shortcutpath') === wrapperFile
      )
      // appid is parsed as a boolean when its value is 0 or 1
      const appId = Number(entry?.appid)
      if (entry && !Number.isNaN(appId)) {
        return appId
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  return undefined
}

/**
 * Adds a non-steam game to a running Steam client via the
 * SteamClient API. Takes effect without a Steam restart.
 * @returns boolean
 */
async function addNonSteamGameViaSteamClient(props: {
  game: Game
  gameInfo: GameInfo
  steamUserdataDir: string
}): Promise<boolean> {
  const { game, gameInfo, steamUserdataDir } = props
  try {
    const shortcuts = await getSteamClientShortcuts()
    const existing = shortcuts.find((shortcut) =>
      matchesHeroicGame(shortcut, gameInfo)
    )
    let appId = existing?.appid
    const alreadyAdded = appId !== undefined

    if (appId === undefined) {
      const { exe, startDir, launchOptions } =
        await buildShortcutEntryConfig(gameInfo)


      appId = await addShortcutViaSteamClient({
        name: gameInfo.title,
        exe,
        startDir,
        launchOptions,
        icon: await findIcon(gameInfo)
      })

      // appDetailsStore can briefly keep the pre-add state, so poll
      // before declaring the shortcut incomplete.
      let persisted = false
      for (let attempt = 0; attempt < 5 && !persisted; attempt++) {
        const stored = (await getSteamClientShortcuts()).find(
          (shortcut) => shortcut.appid === appId
        )
        persisted = Boolean(
          stored?.launchOptions.includes(
            `appName=${gameInfo.app_name}&runner=${gameInfo.runner}`
          )
        )
        if (!persisted) {
          await new Promise((resolve) => setTimeout(resolve, 500))
        }
      }
      if (!persisted) {
        try {
          await removeShortcutViaSteamClient(appId)
        } catch (error) {
          logWarning(
            [
              `Failed to remove the incomplete shortcut of ${gameInfo.title} with:`,
              error
            ],
            LogPrefix.Shortcuts
          )
        }
        throw new Error(
          'The Steam client did not persist the shortcut launch options'
        )
      }
    }

    const shortAppId = appId >>> 0
    const images = await prepareImagesForAllUsers({
      game,
      gameInfo,
      steamUserdataDir,
      appID: gridAppIDsFromShortAppId(shortAppId)
    })

    if (images) {
      const artwork = [
        [images.coverArt, steamClientArtworkTypes.grid],
        [images.backGroundArt, steamClientArtworkTypes.hero],
        [images.logoArt, steamClientArtworkTypes.logo],
        [images.headerArt, steamClientArtworkTypes.wideGrid]
      ] as const
      for (const [imagePath, assetType] of artwork) {
        await setShortcutArtworkViaSteamClient({
          appId: shortAppId,
          imagePath,
          assetType
        })
      }
    }

    logInfo(
      alreadyAdded
        ? `${gameInfo.title} is already added to Steam.`
        : `${gameInfo.title} was successfully added to Steam.`,
      LogPrefix.Shortcuts
    )
    notifyFrontend(alreadyAdded ? 'already' : 'added', gameInfo.title)
    return true
  } catch (error) {
    logError(
      [`Failed to add ${gameInfo.title} to Steam with:`, error],
      LogPrefix.Shortcuts
    )
    showErrorInFrontend({
      gameTitle: gameInfo.title,
      error: `${error}`,
      adding: true
    })
    return false
  }
}

/**
 * Adds a non-steam game to steam via editing shortcuts.vdf
 * @param game the {@link Game} to add
 * @returns boolean
 */
async function addNonSteamGame(game: Game): Promise<boolean> {
  const gameInfo = game.getGameInfo()
  const steamPath = await getSteamPath()
  const steamUserdataDir = join(steamPath, 'userdata')

  if (isSteamRunning(steamPath)) {
    if (await isSteamClientApiAvailable()) {
      return addNonSteamGameViaSteamClient({ game, gameInfo, steamUserdataDir })
    }

    enableSteamClientApiOnNextStart(steamPath)

    const alreadyAdded = await isAddedToSteam(game)
    if (!alreadyAdded) {
      const { exe, startDir, launchOptions } =
        await buildShortcutEntryConfig(gameInfo)


      const addedViaUrlHandler = await addNonSteamGameViaUrlHandler({
        gameInfo,
        exe,
        startDir,
        launchOptions,
        icon: await findIcon(gameInfo)
      })

      if (!addedViaUrlHandler) {
        showSteamRunningError({
          steamPath,
          gameTitle: gameInfo.title,
          adding: true
        })
        return false
      }

      const appId = await findWrapperShortcutAppId(
        steamUserdataDir,
        steamShortcutWrapperPath({
          app_name: gameInfo.app_name,
          runner: gameInfo.runner
        })
      )
      if (appId !== undefined) {
        await prepareImagesForAllUsers({
          game,
          gameInfo,
          steamUserdataDir,
          appID: gridAppIDsFromShortAppId(appId >>> 0)
        })
      } else {
        logWarning(
          `Could not find the Steam shortcut of ${gameInfo.title} to set its artwork.`,
          LogPrefix.Shortcuts
        )
      }
    }

    notifyFrontend(alreadyAdded ? 'already' : 'added', gameInfo.title)
    return true
  }

  const steamID = await findSteamID(game)

  const { folders, error } = checkSteamUserDataDir(steamUserdataDir)

  if (error) {
    logError(error, LogPrefix.Shortcuts)
    showErrorInFrontend({
      gameTitle: gameInfo.title,
      error,
      adding: true
    })
    return false
  }

  const errors = []
  let added = false
  let alreadyAdded = true
  for (const folder of folders) {
    const configDir = join(steamUserdataDir, folder, 'config')
    const shortcutsFile = join(configDir, 'shortcuts.vdf')

    mkdirSync(configDir, { recursive: true })

    if (!existsSync(shortcutsFile)) {
      writeShortcutFile(shortcutsFile, { shortcuts: [] })
    }

    const result = readValidShortcuts(shortcutsFile)
    if (Array.isArray(result)) {
      errors.push(
        `Can't add "${gameInfo.title}" to Steam user "${folder}". "${shortcutsFile}" is corrupted!`,
        ...result
      )
      continue
    }

    if (findShortcut(result.shortcuts, gameInfo) > -1) {
      added = true
      continue
    }

    alreadyAdded = false

    // add new Entry
    const { exe, startDir, launchOptions } =
      await buildShortcutEntryConfig(gameInfo)
    const appName = gameInfo.title
    await prepareImagesForSteam({
      steamUserConfigDir: configDir,
      appID: {
        bigPictureAppID: generateAppId(exe, appName),
        otherGridAppID: generateShortAppId(exe, appName)
      },
      gameInfo,
      steamID
    })

    const icon = await findIcon(gameInfo)
    const lastPlayed = tsStore.get_nodefault(`${gameInfo.app_name}.lastPlayed`)
    result.shortcuts.push({
      AppName: appName,
      Exe: exe,
      StartDir: startDir,
      appid: generateShortcutId(exe, appName),
      ...(icon && { icon }),
      LaunchOptions: launchOptions,
      IsHidden: false,
      AllowDesktopConfig: true,
      AllowOverlay: true,
      OpenVR: false,
      Devkit: false,
      DevkitOverrideAppID: false,
      LastPlayTime: lastPlayed ? new Date(lastPlayed) : new Date()
    } as ShortcutEntry)

    // rewrite shortcuts.vdf
    const writeError = writeShortcutFile(shortcutsFile, result.content)

    if (writeError) {
      errors.push(writeError)
      continue
    }

    added = true
  }

  if (!added) {
    const errorMessage = errors.join('\n')
    logError(errorMessage, LogPrefix.Shortcuts)
    showErrorInFrontend({
      gameTitle: gameInfo.title,
      error: errorMessage,
      adding: true
    })
    return false
  }

  if (errors.length === 0) {
    logInfo(
      alreadyAdded
        ? `${gameInfo.title} is already added to Steam.`
        : `${gameInfo.title} was successfully added to Steam.`,
      LogPrefix.Shortcuts
    )

    notifyFrontend(alreadyAdded ? 'already' : 'added-restart', gameInfo.title)
  } else {
    logWarning(
      `${gameInfo.title} could not be added to all found Steam users.`,
      LogPrefix.Shortcuts
    )
    logError(errors.join('\n'), LogPrefix.Shortcuts)

    notifyFrontend('added-partly', gameInfo.title)
  }
  return true
}

/**
 * Removes a non-steam game from a running Steam client via the
 * SteamClient API. Takes effect without a Steam restart.
 */
async function removeNonSteamGameViaSteamClient(props: {
  gameInfo: GameInfo
  steamUserdataDir: string
}): Promise<boolean> {
  const { gameInfo, steamUserdataDir } = props
  try {
    const shortcuts = await getSteamClientShortcuts()
    const existing = shortcuts.find((shortcut) =>
      matchesHeroicGame(shortcut, gameInfo)
    )
    if (!existing) {
      return true
    }

    await removeShortcutViaSteamClient(existing.appid)
    removeSteamShortcutWrapper(gameInfo)

    const shortAppId = existing.appid >>> 0
    const { folders } = checkSteamUserDataDir(steamUserdataDir)
    for (const folder of folders) {
      const configDir = join(steamUserdataDir, folder, 'config')
      if (!existsSync(configDir)) {
        continue
      }
      removeImagesFromSteam({
        steamUserConfigDir: configDir,
        appID: gridAppIDsFromShortAppId(shortAppId),
        gameInfo
      })
      removeImagesFromSteam({
        steamUserConfigDir: configDir,
        appID: {
          bigPictureAppID: generateAppId(existing.exe, existing.appName),
          otherGridAppID: generateShortAppId(existing.exe, existing.appName)
        },
        gameInfo
      })
    }

    logInfo(
      `${gameInfo.title} was successfully removed from Steam.`,
      LogPrefix.Shortcuts
    )
    notifyFrontend('removed', gameInfo.title)
    return true
  } catch (error) {
    logError(
      [`Failed to remove ${gameInfo.title} from Steam with:`, error],
      LogPrefix.Shortcuts
    )
    showErrorInFrontend({
      gameTitle: gameInfo.title,
      error: `${error}`,
      adding: false
    })
    return false
  }
}

/**
 * Removes a non-steam game from steam via editing shortcuts.vdf
 * @param gameInfo @see GameInfo of the game to remove
 * @param steamUserdataDir Path to steam userdata directory, optional
 * @returns true if the game is no longer added to Steam
 */
async function removeNonSteamGame(game: Game): Promise<boolean> {
  const gameInfo = game.getGameInfo()
  const steamPath = await getSteamPath()
  const steamUserdataDir = join(steamPath, 'userdata')

  if (isSteamRunning(steamPath)) {
    if (await isSteamClientApiAvailable()) {
      return removeNonSteamGameViaSteamClient({ gameInfo, steamUserdataDir })
    }
    showSteamRunningError({
      steamPath,
      gameTitle: gameInfo.title,
      adding: false
    })
    return false
  }

  const { folders, error } = checkSteamUserDataDir(steamUserdataDir)

  // we don't show a error here.
  // If someone changes the steam path to a invalid one
  // we just assume it is removed
  if (error) {
    logWarning(error, LogPrefix.Shortcuts)
    return true
  }

  const errors = []
  let removed = false
  for (const folder of folders) {
    const configDir = join(steamUserdataDir, folder, 'config')
    const shortcutsFile = join(configDir, 'shortcuts.vdf')

    if (!existsSync(shortcutsFile)) {
      continue
    }

    const result = readValidShortcuts(shortcutsFile)
    if (Array.isArray(result)) {
      errors.push(
        `Can't remove "${gameInfo.title}" from Steam user "${folder}". "${shortcutsFile}" is corrupted!`,
        ...result
      )
      continue
    }

    const index = findShortcut(result.shortcuts, gameInfo)
    if (index < 0) {
      continue
    }
    const [shortcutObj] = result.shortcuts.splice(index, 1)

    const exe = getProperty(shortcutObj, 'exe') ?? ''
    const appName = getProperty(shortcutObj, 'appname') ?? ''

    // rewrite shortcuts.vdf
    const writeError = writeShortcutFile(shortcutsFile, result.content)

    if (writeError) {
      errors.push(writeError)
      continue
    }

    removed = true

    const appId = Number(shortcutObj.appid)
    removeImagesFromSteam({
      steamUserConfigDir: configDir,
      appID: !Number.isNaN(appId)
        ? gridAppIDsFromShortAppId(appId >>> 0)
        : {
            bigPictureAppID: generateAppId(exe, appName),
            otherGridAppID: generateShortAppId(exe, appName)
          },
      gameInfo
    })
  }

  if (removed) {
    removeSteamShortcutWrapper(gameInfo)
  }

  if (errors.length === 0) {
    // game was not on any steam shortcut
    // nothing to notify
    if (!removed) {
      return true
    }

    logInfo(
      `${gameInfo.title} was successfully removed from Steam.`,
      LogPrefix.Shortcuts
    )

    notifyFrontend('removed-restart', gameInfo.title)
    return true
  } else {
    logWarning(
      `${gameInfo.title} could not be removed from all found Steam users.`,
      LogPrefix.Shortcuts
    )
    logError(errors.join('\n'), LogPrefix.Shortcuts)

    notifyFrontend('removed-partly', gameInfo.title)
    return false
  }
}

/**
 * Checks if a game was added to shortcuts.vdf
 * @param game The {@link Game} to check
 * @returns boolean
 */
async function isAddedToSteam(game: Game): Promise<boolean> {
  const gameInfo = game.getGameInfo()
  const steamPath = await getSteamPath()
  const steamUserdataDir = join(steamPath, 'userdata')

  if (isSteamRunning(steamPath) && (await isSteamClientApiAvailable())) {
    try {
      const shortcuts = await getSteamClientShortcuts()
      return shortcuts.some((shortcut) => matchesHeroicGame(shortcut, gameInfo))
    } catch (error) {
      logWarning(
        ['Failed to list Steam shortcuts with:', error],
        LogPrefix.Shortcuts
      )
    }
  }

  const { folders } = checkSteamUserDataDir(steamUserdataDir)
  return folders.some((folder) => {
    const file = join(steamUserdataDir, folder, 'config', 'shortcuts.vdf')
    if (!existsSync(file)) return false

    const result = readValidShortcuts(file)
    if (Array.isArray(result)) {
      logWarning([`Failed to read ${file} with:`, ...result], LogPrefix.Shortcuts)
      return false
    }
    return findShortcut(result.shortcuts, gameInfo) > -1
  })
}

export { addNonSteamGame, removeNonSteamGame, isAddedToSteam }
