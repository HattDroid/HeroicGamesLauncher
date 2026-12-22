import AdmZip from 'adm-zip'
import { existsSync } from 'graceful-fs'
import { z } from 'zod'

import { logWarning, LogPrefix } from 'backend/logger'
import type { Runner, WineVersionInfo } from 'common/types'
import type {
  CredentialValidation,
  HeroicBackupManifest,
  HeroicBackupValidationReport,
  InstalledGameSummary,
  PerGamePathIssue,
  WineVersionIssue
} from 'common/types/importExport'
import { wineDownloaderInfoStore } from 'backend/wine/manager/utils'

import {
  BACKUP_FORMAT_VERSION,
  BACKUP_PATHS,
  toBackupPlatform
} from './constants'

const PER_GAME_DIR = BACKUP_PATHS.perGameSettings.dir

function safeJsonParse<T>(data: Buffer | undefined | null): T | null {
  if (!data) return null
  try {
    return JSON.parse(data.toString('utf-8')) as T
  } catch {
    return null
  }
}

function getManifest(zip: AdmZip): HeroicBackupManifest | null {
  const entry = zip.getEntry(BACKUP_PATHS.manifest)
  if (!entry) return null
  return safeJsonParse<HeroicBackupManifest>(entry.getData())
}

const BackupManifestSchema = z.object({
  formatVersion: z.number(),
  createdAt: z.string(),
  heroicVersion: z.string(),
  platform: z.enum(['linux', 'darwin', 'win32']),
  stages: z.array(z.string()),
  counts: z.object({
    perGameSettings: z.number(),
    installedGames: z.record(z.string(), z.number()),
    credentials: z.record(z.string(), z.boolean()),
    fixesIncluded: z.boolean(),
    themesIncluded: z.boolean(),
    wineVersions: z.number(),
    sideloadGames: z.number(),
    categories: z.number().optional(),
    playtimeGames: z.number().optional()
  })
})

export function isHeroicBackupManifest(v: unknown): v is HeroicBackupManifest {
  return BackupManifestSchema.safeParse(v).success
}

interface ZipGameInfo {
  app_name: string
  title?: string
  is_installed?: boolean
  install?: { install_path?: string; platform?: string }
}

function readLibraryEntry(
  zip: AdmZip,
  entryPath: string,
  key: 'library' | 'games'
): ZipGameInfo[] {
  const entry = zip.getEntry(entryPath)
  if (!entry) return []
  const data = safeJsonParse<Record<string, unknown>>(entry.getData())
  const list = data?.[key]
  return Array.isArray(list) ? (list as ZipGameInfo[]) : []
}

type TitleMap = Record<string, { title: string; runner: Runner }>

function buildGameTitleMap(zip: AdmZip): TitleMap {
  const { libraryCache, sideloadLibrary } = BACKUP_PATHS
  const libraries: [string, 'library' | 'games', Runner][] = [
    [libraryCache.legendaryLibrary, 'library', 'legendary'],
    [libraryCache.gogLibrary, 'games', 'gog'],
    [libraryCache.nileLibrary, 'library', 'nile'],
    [libraryCache.zoomLibrary, 'games', 'zoom'],
    [libraryCache.itchioLibrary, 'library', 'itchio'],
    [sideloadLibrary.library, 'games', 'sideload']
  ]
  const out: TitleMap = {}
  for (const [path, key, runner] of libraries) {
    for (const game of readLibraryEntry(zip, path, key)) {
      if (typeof game?.app_name !== 'string') continue
      out[game.app_name] ??= { title: game.title ?? game.app_name, runner }
    }
  }
  return out
}

interface InstallInfo {
  runner: Runner
  installPath: string
}

function buildInstallMap(zip: AdmZip): Record<string, InstallInfo> {
  const { libraryCache, sideloadLibrary } = BACKUP_PATHS
  const out: Record<string, InstallInfo> = {}
  const read = <T>(path: string) =>
    safeJsonParse<T>(zip.getEntry(path)?.getData())
  const add = (runner: Runner, appName?: string, installPath?: string) => {
    if (appName && installPath) out[appName] = { runner, installPath }
  }

  for (const path of [
    libraryCache.legendaryInstalled,
    libraryCache.legendaryThirdParty
  ]) {
    const games = read<Record<string, { install_path?: string }>>(path) ?? {}
    for (const [appName, info] of Object.entries(games)) {
      add('legendary', appName, info?.install_path)
    }
  }

  const gog = read<{
    installed?: { appName?: string; install_path?: string }[]
  }>(libraryCache.gogInstalled)
  for (const game of gog?.installed ?? []) {
    add('gog', game?.appName, game?.install_path)
  }

  const nile = read<{ id?: string; path?: string }[]>(
    libraryCache.nileInstalled
  )
  if (Array.isArray(nile)) {
    for (const game of nile) add('nile', game?.id, game?.path)
  }

  for (const game of readLibraryEntry(
    zip,
    libraryCache.itchioLibrary,
    'library'
  )) {
    if (game?.is_installed) {
      add('itchio', game.app_name, game.install?.install_path)
    }
  }
  for (const game of readLibraryEntry(zip, sideloadLibrary.library, 'games')) {
    add('sideload', game?.app_name, game?.install?.install_path)
  }
  return out
}

function readPerGamePrefix(zip: AdmZip, appName: string): string | undefined {
  const entry = zip.getEntry(`${PER_GAME_DIR}${appName}.json`)
  if (!entry) return undefined
  const parsed = safeJsonParse<Record<string, unknown>>(entry.getData())
  if (!parsed) return undefined
  const gameBlock = parsed[appName]
  if (!gameBlock || typeof gameBlock !== 'object') return undefined
  const prefix = (gameBlock as Record<string, unknown>)['winePrefix']
  return typeof prefix === 'string' ? prefix : undefined
}

function listPerGameAppNames(zip: AdmZip): string[] {
  const names: string[] = []
  for (const entry of zip.getEntries()) {
    if (!entry.entryName.startsWith(PER_GAME_DIR)) continue
    if (entry.isDirectory) continue
    const file = entry.entryName.slice(PER_GAME_DIR.length)
    if (!file.endsWith('.json')) continue
    names.push(file.slice(0, -'.json'.length))
  }
  return names
}

type Json = Record<string, unknown> | undefined

/** Where each store keeps its login, and the name of the account in it */
const credentialFiles: Record<
  'legendary' | 'nile' | 'gog' | 'zoom' | 'itchio',
  { path: string; name: (data: NonNullable<Json>) => unknown }
> = {
  legendary: {
    path: BACKUP_PATHS.credentials.legendaryUser,
    name: (data) => data['displayName']
  },
  nile: {
    path: BACKUP_PATHS.credentials.nileUser,
    name: (data) =>
      ((data['extensions'] as Json)?.['customer_info'] as Json)?.['name']
  },
  gog: {
    path: BACKUP_PATHS.credentials.gogConfig,
    name: (data) => (data['userData'] as Json)?.['username']
  },
  zoom: {
    path: BACKUP_PATHS.credentials.zoomConfig,
    name: (data) => data['username']
  },
  itchio: {
    path: BACKUP_PATHS.credentials.itchioConfig,
    name: (data) => {
      const user = data['userData'] as Json
      return user?.['displayName'] ?? user?.['username']
    }
  }
}

function buildCredentialsReport(
  manifest: HeroicBackupManifest,
  zip: AdmZip
): CredentialValidation[] {
  const runners = Object.keys(credentialFiles) as (keyof typeof credentialFiles)[]
  return runners.map((runner) => {
    const { path, name } = credentialFiles[runner]
    const entry = zip.getEntry(path)
    const data = safeJsonParse<NonNullable<Json>>(entry?.getData())
    const displayName = data ? name(data) : undefined
    return {
      runner,
      present: !!entry || !!manifest.counts.credentials?.[runner],
      status: entry ? 'valid' : 'missing',
      displayName: typeof displayName === 'string' ? displayName : undefined
    }
  })
}

function buildInstalledOK(
  installMap: Record<string, InstallInfo>,
  titleMap: TitleMap
): InstalledGameSummary[] {
  const out: InstalledGameSummary[] = []
  for (const [appName, install] of Object.entries(installMap)) {
    if (!install?.installPath) continue
    if (!existsSync(install.installPath)) continue
    out.push({
      appName,
      installPath: install.installPath,
      runner: titleMap[appName]?.runner ?? install.runner,
      title: titleMap[appName]?.title ?? appName
    })
  }
  out.sort((a, b) => a.title.localeCompare(b.title))
  return out
}

function buildPathIssues(
  zip: AdmZip,
  appNames: string[],
  installMap: Record<string, InstallInfo>,
  titleMap: TitleMap
): PerGamePathIssue[] {
  const issues: PerGamePathIssue[] = []
  const candidates = new Set<string>([
    ...appNames,
    ...Object.keys(installMap),
    ...Object.keys(titleMap)
  ])

  for (const appName of candidates) {
    const install = installMap[appName]
    const prefix = readPerGamePrefix(zip, appName)
    const title = titleMap[appName]?.title ?? appName
    const runner = titleMap[appName]?.runner ?? install?.runner ?? 'sideload'

    const installBroken =
      install?.installPath && !existsSync(install.installPath)
    const prefixBroken = prefix && !existsSync(prefix)
    if (!installBroken && !prefixBroken) continue

    issues.push({
      appName,
      title,
      runner,
      installPath: install?.installPath,
      installPathIssue: installBroken ? 'broken' : undefined,
      prefixPath: prefix,
      prefixPathIssue: prefixBroken ? 'broken' : undefined
    })
  }

  return issues
}

function buildWineVersionIssues(zip: AdmZip): WineVersionIssue[] {
  const entry = zip.getEntry(BACKUP_PATHS.wineMetadata.store)
  if (!entry) return []
  const data = safeJsonParse<{ 'wine-releases'?: WineVersionInfo[] }>(
    entry.getData()
  )
  const backupVersions = data?.['wine-releases']
  if (!Array.isArray(backupVersions)) return []

  const localVersions = wineDownloaderInfoStore.get('wine-releases', [])
  const installedLocally = new Set(
    localVersions.filter((v) => v.isInstalled).map((v) => v.version)
  )
  const availableLocally = new Set(localVersions.map((v) => v.version))

  const issues: WineVersionIssue[] = []
  for (const v of backupVersions) {
    if (!v?.isInstalled) continue
    if (installedLocally.has(v.version)) continue
    issues.push({
      displayName: v.version,
      version: v.version,
      downloadable: availableLocally.has(v.version)
    })
  }
  return issues
}

export function validateHeroicBackup(
  sourcePath: string
): HeroicBackupValidationReport {
  const errors: string[] = []
  const warnings: string[] = []

  let zip: AdmZip
  try {
    zip = new AdmZip(sourcePath)
  } catch (error) {
    logWarning(
      ['Failed to open backup archive:', error],
      LogPrefix.ImportExport
    )
    return emptyReport(['Could not open archive', String(error)], [])
  }

  const rawManifest = getManifest(zip)
  if (!isHeroicBackupManifest(rawManifest)) {
    return emptyReport(['Archive is missing a valid manifest.json'], [])
  }

  const manifest = rawManifest
  const formatSupported = manifest.formatVersion <= BACKUP_FORMAT_VERSION
  if (!formatSupported) {
    errors.push(
      `Backup format version ${manifest.formatVersion} is newer than this Heroic build supports (${BACKUP_FORMAT_VERSION}).`
    )
  }

  const platformMatches = manifest.platform === toBackupPlatform()
  if (!platformMatches) {
    warnings.push(
      `This backup was created on ${manifest.platform}; current platform is ${toBackupPlatform()}. Install paths and prefixes may not be valid.`
    )
  }

  const perGameAppNames = listPerGameAppNames(zip)
  const titleMap = buildGameTitleMap(zip)
  const installMap = buildInstallMap(zip)
  const credentials = buildCredentialsReport(manifest, zip)
  const pathIssues = buildPathIssues(zip, perGameAppNames, installMap, titleMap)
  const installedOK = buildInstalledOK(installMap, titleMap)
  const missingWineVersions = buildWineVersionIssues(zip)

  return {
    ok: errors.length === 0,
    manifest,
    perGameAppNames,
    gameTitles: titleMap,
    platformMatches,
    formatSupported,
    credentials,
    pathIssues,
    installedOK,
    missingWineVersions,
    errors,
    warnings
  }
}

function emptyReport(
  errors: string[],
  warnings: string[]
): HeroicBackupValidationReport {
  return {
    ok: false,
    manifest: {
      formatVersion: 0,
      createdAt: '',
      heroicVersion: '',
      platform: 'linux',
      stages: [],
      counts: {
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
        sideloadGames: 0
      }
    },
    perGameAppNames: [],
    gameTitles: {},
    platformMatches: false,
    formatSupported: false,
    credentials: [],
    pathIssues: [],
    installedOK: [],
    missingWineVersions: [],
    errors,
    warnings
  }
}
