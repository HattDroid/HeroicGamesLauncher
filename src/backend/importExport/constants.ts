import type AdmZip from 'adm-zip'
import { readFileSync } from 'graceful-fs'
import type { BackupManifest } from 'common/types/importExport'

export const BACKUP_FORMAT_VERSION = 1

export const BACKUP_PATHS = {
  manifest: 'manifest.json',
  globalSettings: {
    config: 'globalSettings/config.json',
    fixesDir: 'globalSettings/fixes/',
    themesDir: 'globalSettings/themes/'
  },
  perGameSettings: {
    dir: 'perGameSettings/'
  },
  playtime: {
    file: 'playtime/timestamp.json'
  },
  credentials: {
    legendaryUser: 'credentials/legendary/user.json',
    nileUser: 'credentials/nile/user.json',
    gogConfig: 'credentials/gog/config.json',
    gogAuth: 'credentials/gog/auth.json',
    zoomConfig: 'credentials/zoom/config.json',
    zoomToken: 'credentials/zoom/.zoom.token',
    itchioConfig: 'credentials/itchio/config.json',
    itchioButlerDb: 'credentials/itchio/butler.db'
  },
  libraryCache: {
    legendaryLibrary: 'libraryCache/legendary_library.json',
    gogLibrary: 'libraryCache/gog_library.json',
    nileLibrary: 'libraryCache/nile_library.json',
    zoomLibrary: 'libraryCache/zoom_library.json',
    legendaryInstalled: 'libraryCache/legendary/installed.json',
    legendaryThirdParty: 'libraryCache/legendary/third-party-installed.json',
    legendaryMetadataDir: 'libraryCache/legendary/metadata/',
    gogInstalled: 'libraryCache/gog/installed.json',
    nileInstalled: 'libraryCache/nile/installed.json',
    nileLibraryFile: 'libraryCache/nile/library.json',
    itchioLibrary: 'libraryCache/itchio/library.json'
  },
  sideloadLibrary: {
    library: 'sideloadLibrary/library.json'
  },
  categories: {
    file: 'categories/customCategories.json'
  },
  wineMetadata: {
    store: 'wineMetadata/wine-downloader-info.json'
  }
} as const

export const emptyCounts = (): BackupManifest['counts'] => ({
  perGameSettings: 0,
  installedGames: {},
  credentials: {
    legendary: false,
    gog: false,
    nile: false,
    zoom: false,
    itchio: false
  },
  fixesIncluded: false,
  themesIncluded: false,
  wineVersions: 0,
  sideloadGames: 0,
  categories: 0
})

/** Null if the backup does not have the file, or it is damaged */
export function readZipJson<T>(zip: AdmZip, path: string): T | null {
  try {
    const text = zip.getEntry(path)?.getData().toString('utf-8')
    return text ? (JSON.parse(text) as T) : null
  } catch {
    return null
  }
}

/** Number of entries in the list which `getList` finds in a JSON file */
export function countInFile(
  path: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getList: (data: any) => unknown[] | undefined
): number {
  try {
    const list = getList(JSON.parse(readFileSync(path, 'utf-8')))
    return Array.isArray(list) ? list.length : 0
  } catch {
    return 0
  }
}

export function toBackupPlatform(): 'linux' | 'darwin' | 'win32' {
  const { platform } = process
  return platform === 'darwin' || platform === 'win32' ? platform : 'linux'
}
