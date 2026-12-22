/**
 * @file  Defines functions to update, download or remove available
 *        tool releases.
 */

import { existsSync, mkdirSync, rmSync } from 'graceful-fs'
import { logError, logInfo, LogPrefix, logWarning } from 'backend/logger'
import {
  WineVersionInfo,
  Repositorys,
  WineManagerStatus,
  ReleasesInfo
} from 'common/types'

import { getAvailableVersions, installVersion } from './downloader/main'
import { isCompatibleDownload } from './downloader/utilities'
import { sendFrontendMessage } from '../../ipc'
import { TypeCheckedStoreBackend } from 'backend/electron_store'
import {
  createAbortController,
  deleteAbortController
} from 'backend/utils/aborthandler/aborthandler'
import { toolsPath } from 'backend/constants/paths'
import { isLinux, isWindows } from 'backend/constants/environment'
import { GlobalConfig } from '../../config'
import { join } from 'path'
import { backendEvents } from 'backend/backend_events'

export const wineDownloaderInfoStore = new TypeCheckedStoreBackend(
  'wineDownloaderInfoStore',
  {
    cwd: 'store',
    name: 'wine-downloader-info'
  }
)

type ToolRelease = Exclude<
  keyof ReleasesInfo,
  'anticheatFiles' | 'knownFixesSha'
>

/** The releases offered as "latest" and where they come from */
const latestVersions = (): [string, ToolRelease, Repositorys][] =>
  isLinux
    ? [
        ['GE-Proton-latest', 'ge-proton', Repositorys.PROTONGE],
        ['Proton-CachyOS-latest', 'proton-cachyos', Repositorys.PROTONCACHYOS]
      ]
    : [
        ['Wine-Crossover-latest', 'wine-crossover', Repositorys.WINECROSSOVER],
        [
          'Wine-Staging-macOS-latest',
          'wine-staging',
          Repositorys.WINESTAGINGMACOS
        ],
        [
          'Game-Porting-Toolkit-latest',
          'game-porting-toolkit',
          Repositorys.GPTK
        ]
      ]

// Refresh incompatible cached assets even if the release date is unchanged.
function localVersionNeedsUpdate(
  localVersion: WineVersionInfo | undefined,
  latestRelease: { published_at: string; tag: string }
) {
  if (!localVersion) return false

  return (
    !isCompatibleDownload(localVersion.type, localVersion.download) ||
    Date.parse(localVersion.date) <
      Date.parse(latestRelease.published_at.replace(/T.*/, ''))
  )
}

// Fetch the latest releases of the different translation layers but only
// if the cached latest version is outdated or targets another architecture.
//
// Note that this updates the list of releases of a given repo if and only if
// we already have a list for that given repo
export async function updateWineListsIfOutdated(releasesData: ReleasesInfo) {
  if (isWindows) return

  const localWines = wineDownloaderInfoStore.get('wine-releases', [])
  const repositoriesToFetch = latestVersions()
    .filter(([version, release]) =>
      localVersionNeedsUpdate(
        localWines.find((wine) => wine.version === version),
        releasesData[release]
      )
    )
    .map(([, , repository]) => repository)

  if (repositoriesToFetch.length > 0) {
    await updateWineVersionInfos(true, repositoriesToFetch)
  }
}

// Old names count too: "Proton-" was dropped from the version and
// "Proton-GE-latest" became "GE-Proton-latest"
const isSameRelease = (release: WineVersionInfo, old: WineVersionInfo) =>
  release.type === old.type &&
  (release.version === old.version ||
    (isLinux &&
      release.type === 'GE-Proton' &&
      (`Proton-${release.version}` === old.version ||
        (release.version === 'GE-Proton-latest' &&
          old.version === 'Proton-GE-latest'))))

async function updateWineVersionInfos(
  fetch = false,
  repositorys: Repositorys[] = latestVersions().map(([, , repo]) => repo),
  count = 50
): Promise<WineVersionInfo[]> {
  logInfo('Updating wine versions info', LogPrefix.WineDownloader)

  // A release without a download URL can't be installed and has no size, so
  // only keep it if it's already installed
  const stored = wineDownloaderInfoStore.get('wine-releases', [])
  const cached = stored.filter(
    (release) =>
      (!!release.download &&
        isCompatibleDownload(release.type, release.download)) ||
      (!!release.installDir && existsSync(release.installDir))
  )

  let releases = cached
  if (fetch) {
    logInfo('Fetching upstream information...', LogPrefix.WineDownloader)
    releases = (await getAvailableVersions({
      repositorys,
      count
    })) as WineVersionInfo[]

    for (const old of cached) {
      if (!old.installDir || !existsSync(old.installDir)) continue

      const release = releases.find((release) => isSameRelease(release, old))
      if (!release) {
        releases.push(old)
        continue
      }
      release.installDir = old.installDir
      release.isInstalled = old.isInstalled
      release.disksize = old.disksize
      if (
        release.download !== old.download ||
        release.checksum !== old.checksum ||
        old.hasUpdate
      ) {
        release.hasUpdate = true
      }
    }

    // Refresh versioned metadata too: a cached URL may target another architecture.
    const releasesToStore = [...cached]
    for (const release of releases) {
      const index = releasesToStore.findIndex(
        (old) =>
          old.type === release.type &&
          (old.version === release.version ||
            old.version === `Proton-${release.version}`)
      )
      if (index === -1) releasesToStore.push(release)
      else releasesToStore[index] = release
    }

    wineDownloaderInfoStore.set(
      'wine-releases',
      releasesToStore.sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    )
  } else if (cached.length !== stored.length) {
    wineDownloaderInfoStore.set('wine-releases', cached)
  }

  logInfo('wine versions updated', LogPrefix.WineDownloader)
  sendFrontendMessage('wineVersionsUpdated')
  return releases
}

/** Changes a stored release. Returns false if it isn't in the store. */
function updateStoredRelease(
  version: string,
  changes: Partial<WineVersionInfo>
): boolean {
  const releases = wineDownloaderInfoStore.get('wine-releases', [])
  const release = releases.find((stored) => stored.version === version)
  if (!release) {
    logError(
      `Can't find ${version} in electron-store -> wine-downloader-info.json!`,
      LogPrefix.WineDownloader
    )
    return false
  }
  Object.assign(release, changes)
  wineDownloaderInfoStore.set('wine-releases', releases)
  return true
}

function getInstallDir(release: WineVersionInfo): string {
  if (release.type.includes('Wine')) return join(toolsPath, 'wine')
  if (release.type.includes('Toolkit')) {
    return join(toolsPath, 'game-porting-toolkit')
  }

  const { downloadProtonToSteam, defaultSteamPath } =
    GlobalConfig.get().getSettings()
  if (downloadProtonToSteam && defaultSteamPath) {
    if (existsSync(join(defaultSteamPath, 'steam.sh'))) {
      return join(defaultSteamPath, 'compatibilitytools.d')
    }
    logWarning(
      `Configured Steam path ("${defaultSteamPath}") does not appear to be valid, installing into Zero tools path instead`,
      LogPrefix.WineDownloader
    )
  }
  return join(toolsPath, 'proton')
}

async function installWineVersion(
  release: WineVersionInfo,
  onProgress: (status: WineManagerStatus) => void
) {
  let updatedInfo: WineVersionInfo
  const variant = release.hasUpdate ? 'update' : 'installation'

  logInfo(
    `Start ${variant} of wine version ${release.version}`,
    LogPrefix.WineDownloader
  )

  const installDir = getInstallDir(release)
  mkdirSync(installDir, { recursive: true })

  const abortController = createAbortController(release.version)

  try {
    const response = await installVersion({
      versionInfo: release,
      installDir,
      overwrite: release.hasUpdate,
      onProgress: onProgress,
      abortSignal: abortController.signal
    })
    updatedInfo = {
      ...response.versionInfo,
      installDir: response.installDir,
      isInstalled: true,
      hasUpdate: false,
      type: release.type
    }
  } catch (error) {
    if (abortController.signal.aborted) {
      logWarning(error, LogPrefix.WineDownloader)
      return 'abort'
    } else {
      logError(error, LogPrefix.WineDownloader)
      return 'error'
    }
  } finally {
    deleteAbortController(release.version)
  }

  if (!updateStoredRelease(release.version, updatedInfo)) return 'error'

  logInfo(
    `Finished ${variant} of wine version ${release.version}`,
    LogPrefix.WineDownloader
  )

  sendFrontendMessage('wineVersionsUpdated')
  return 'success'
}

async function removeWineVersion(release: WineVersionInfo): Promise<boolean> {
  // remove folder if exist
  if (release.installDir !== undefined && existsSync(release.installDir)) {
    try {
      rmSync(release.installDir, { recursive: true })
      backendEvents.emit('wineVersionUninstalled', release)
    } catch (error) {
      logError(error, LogPrefix.WineDownloader)
      logWarning(
        `Couldn't remove folder ${release.installDir}! Still mark wine version ${release.version} as not installed!`,
        LogPrefix.WineDownloader
      )
    }
  }

  const updated = updateStoredRelease(release.version, {
    isInstalled: false,
    installDir: '',
    disksize: 0,
    hasUpdate: false
  })
  if (!updated) return false

  logInfo(
    `Removed wine version ${release.version} succesfully.`,
    LogPrefix.WineDownloader
  )

  sendFrontendMessage('wineVersionsUpdated')
  return true
}

export { updateWineVersionInfos, installWineVersion, removeWineVersion }
