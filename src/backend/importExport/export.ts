import { app } from 'electron'
import { readFileSync, statSync } from 'graceful-fs'
import { posix } from 'path'
import AdmZip from 'adm-zip'

import { logError, logInfo, LogPrefix } from 'backend/logger'
import { configStore, tsStore } from 'backend/constants/key_value_stores'
import { libraryManagerMap } from 'backend/storeManagers'
import type { Runner } from 'common/types'
import type {
  HeroicBackupManifest,
  HeroicExportOptions,
  HeroicExportResult
} from 'common/types/importExport'

import {
  BACKUP_FORMAT_VERSION,
  BACKUP_PATHS,
  toBackupPlatform
} from './constants'
import { sourcePaths, countPlaytimeGames } from './paths'

function addFileIfExists(
  zip: AdmZip,
  sourceFile: string,
  destInZip: string
): boolean {
  if (!statSync(sourceFile, { throwIfNoEntry: false })?.isFile()) return false
  const { dir, base } = posix.parse(destInZip)
  zip.addLocalFile(sourceFile, dir, base)
  return true
}

function addFolderIfExists(
  zip: AdmZip,
  sourceDir: string,
  destInZip: string
): number {
  if (!statSync(sourceDir, { throwIfNoEntry: false })?.isDirectory()) return 0
  const before = zip.getEntries().length
  zip.addLocalFolder(sourceDir, destInZip.replace(/\/$/, ''))
  return zip.getEntries().length - before
}

const addJson = (zip: AdmZip, destInZip: string, content: unknown) =>
  zip.addFile(destInZip, Buffer.from(JSON.stringify(content, null, 2), 'utf-8'))

function countInstalledWineVersions(): number {
  try {
    const { 'wine-releases': releases } = JSON.parse(
      readFileSync(sourcePaths.wine.infoStore(), 'utf-8')
    ) as { 'wine-releases'?: { isInstalled?: boolean }[] }
    return releases?.filter((release) => release?.isInstalled).length ?? 0
  } catch {
    return 0
  }
}

export async function exportHeroicBackup(
  options: HeroicExportOptions
): Promise<HeroicExportResult> {
  const { outputPath, stages } = options
  const zip = new AdmZip()

  const manifest: HeroicBackupManifest = {
    formatVersion: BACKUP_FORMAT_VERSION,
    createdAt: new Date().toISOString(),
    heroicVersion: app.getVersion(),
    platform: toBackupPlatform(),
    stages: [...stages],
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
      sideloadGames: 0,
      categories: 0
    }
  }

  try {
    if (stages.includes('globalSettings')) {
      addFileIfExists(
        zip,
        sourcePaths.globalConfig(),
        BACKUP_PATHS.globalSettings.config
      )
      manifest.counts.fixesIncluded =
        addFolderIfExists(
          zip,
          sourcePaths.fixesDir(),
          BACKUP_PATHS.globalSettings.fixesDir
        ) > 0
      const themesDir = sourcePaths.customThemesDir()
      if (themesDir) {
        manifest.counts.themesIncluded =
          addFolderIfExists(
            zip,
            themesDir,
            BACKUP_PATHS.globalSettings.themesDir
          ) > 0
      }
    }

    if (stages.includes('perGameSettings')) {
      addFolderIfExists(
        zip,
        sourcePaths.gamesConfigDir(),
        BACKUP_PATHS.perGameSettings.dir
      )
      manifest.counts.perGameSettings = zip
        .getEntries()
        .filter(({ entryName }) =>
          /^[^/]+\.json$/.test(
            entryName.replace(BACKUP_PATHS.perGameSettings.dir, '')
          )
        ).length
    }

    if (stages.includes('playtime')) {
      const timestamps = tsStore.raw_store
      addJson(zip, BACKUP_PATHS.playtime.file, timestamps)
      manifest.counts.playtimeGames = countPlaytimeGames(timestamps)
    }

    const runners = Object.keys(libraryManagerMap) as Runner[]

    if (stages.includes('credentials')) {
      for (const runner of runners) {
        const { credentials } = libraryManagerMap[runner].getBackupPaths()
        if (credentials.length === 0) continue
        let loggedIn = false
        for (const file of credentials) {
          const added = addFileIfExists(zip, file.source(), file.destInZip)
          if (added && file.indicatesLogin !== false) loggedIn = true
        }
        manifest.counts.credentials[runner] = loggedIn
      }
    }

    if (stages.includes('libraryCache')) {
      for (const runner of runners) {
        const { libraryCache, installedGames } =
          libraryManagerMap[runner].getBackupPaths()
        for (const file of libraryCache) {
          if (file.kind === 'dir') {
            addFolderIfExists(zip, file.source(), file.destInZip)
          } else {
            addFileIfExists(zip, file.source(), file.destInZip)
          }
        }
        if (installedGames) {
          // Some managers (itch.io) keep installed state in the same file as
          // the library cache, so only add it once but still report the count.
          const alreadyAdded = !!zip.getEntry(installedGames.destInZip)
          if (
            alreadyAdded ||
            addFileIfExists(
              zip,
              installedGames.source(),
              installedGames.destInZip
            )
          ) {
            manifest.counts.installedGames[runner] = installedGames.countGames()
          }
        }
      }
    }

    if (stages.includes('sideloadLibrary')) {
      for (const runner of runners) {
        const { sideloadLibrary } = libraryManagerMap[runner].getBackupPaths()
        if (!sideloadLibrary) continue
        if (
          addFileIfExists(
            zip,
            sideloadLibrary.source(),
            sideloadLibrary.destInZip
          )
        ) {
          manifest.counts.sideloadGames = sideloadLibrary.countGames()
          manifest.counts.installedGames[runner] = manifest.counts.sideloadGames
        }
      }
    }

    if (stages.includes('categories')) {
      const categories = configStore.get('games.customCategories', {})
      addJson(zip, BACKUP_PATHS.categories.file, categories)
      manifest.counts.categories = Object.keys(categories).length
    }

    if (stages.includes('wineMetadata')) {
      if (
        addFileIfExists(
          zip,
          sourcePaths.wine.infoStore(),
          BACKUP_PATHS.wineMetadata.store
        )
      ) {
        manifest.counts.wineVersions = countInstalledWineVersions()
      }
    }

    addJson(zip, BACKUP_PATHS.manifest, manifest)
    await zip.writeZipPromise(outputPath)

    logInfo(['Exported Zero backup to', outputPath], LogPrefix.ImportExport)
    return { success: true, path: outputPath, manifest }
  } catch (error) {
    logError(['Failed to export Zero backup:', error], LogPrefix.ImportExport)
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}
