import { join } from 'path'
import { existsSync, readdirSync, statSync } from 'graceful-fs'
import { app } from 'electron'
import {
  appFolder,
  configPath,
  gamesConfigPath,
  userHome
} from 'backend/constants/paths'
import { GlobalConfig } from 'backend/config'
import { logWarning, LogPrefix } from 'backend/logger'
import type {
  HeroicBackupDiscoveryResult,
  HeroicDiscoveredBackup
} from 'common/types/importExport'

const userData = () => app.getPath('userData')

const storeDir = () => join(userData(), 'store')

export const sourcePaths = {
  appFolder: () => appFolder,
  globalConfig: () => configPath,
  gamesConfigDir: () => gamesConfigPath,
  // Keep the legacy directory available for older backups.
  fixesDir: () => join(appFolder, 'fixes'),
  customThemesDir: () => {
    const { customThemesPath } = GlobalConfig.get().getSettings()
    return customThemesPath && existsSync(customThemesPath)
      ? customThemesPath
      : undefined
  },
  wine: {
    infoStore: () => join(storeDir(), 'wine-downloader-info.json')
  }
}

type HistoryData = Record<string, unknown>

function isRecord(value: unknown): value is HistoryData {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function isPlaytimeData(value: unknown): value is HistoryData {
  if (!isRecord(value)) return false
  return Object.values(value).every((entry) => isHistoryNode(entry))
}

function isHistoryNode(value: unknown): boolean {
  if (!isRecord(value)) return false
  for (const [key, entry] of Object.entries(value)) {
    if (key === 'firstPlayed' || key === 'lastPlayed') {
      if (typeof entry !== 'string') return false
    } else if (key === 'totalPlayed') {
      if (typeof entry !== 'number' || !Number.isFinite(entry) || entry < 0)
        return false
    } else if (isRecord(entry) && !isHistoryNode(entry)) {
      return false
    }
  }
  return true
}

export function countPlaytimeGames(data: HistoryData): number {
  return Object.values(data).reduce<number>((count, value) => {
    if (!isRecord(value)) return count
    if (
      'firstPlayed' in value ||
      'lastPlayed' in value ||
      'totalPlayed' in value
    )
      return count + 1
    return count + countPlaytimeGames(value)
  }, 0)
}

// Electron-store interprets dots in game IDs as nested keys. Merge those
// branches recursively so importing one game doesn't remove its siblings.
export function mergePlaytime(
  local: HistoryData,
  backup: HistoryData
): HistoryData {
  return Object.fromEntries(
    [...new Set([...Object.keys(local), ...Object.keys(backup)])].map((key) => {
      const current = Object.hasOwn(local, key) ? local[key] : undefined
      const incoming = backup[key]
      if (!Object.hasOwn(backup, key)) return [key, current]
      if (isRecord(current) && isRecord(incoming)) {
        return [key, mergePlaytime(current, incoming)]
      }
      return [key, incoming]
    })
  )
}

// Heroic saves exports as `heroic-backup-<timestamp>.zip` in the folder the
// user picked (the home directory by default). Only surface files that match
// that shape so unrelated zips don't clutter the wizard.
const BACKUP_FILE_PREFIX = 'heroic-backup-'
const MAX_RESULTS = 50

function isHeroicBackupFile(fileName: string): boolean {
  const lower = fileName.toLowerCase()
  return lower.startsWith(BACKUP_FILE_PREFIX) && lower.endsWith('.zip')
}

export function discoverHeroicBackups(
  directory: string = userHome
): HeroicBackupDiscoveryResult {
  try {
    const backups: HeroicDiscoveredBackup[] = readdirSync(directory, {
      withFileTypes: true
    })
      .filter((entry) => entry.isFile() && isHeroicBackupFile(entry.name))
      .flatMap((entry) => {
        const path = join(directory, entry.name)
        try {
          const stats = statSync(path)
          return [
            {
              path,
              fileName: entry.name,
              modifiedAt: stats.mtimeMs,
              size: stats.size
            }
          ]
        } catch {
          return []
        }
      })
      .sort((a, b) => b.modifiedAt - a.modifiedAt)
      .slice(0, MAX_RESULTS)

    return { directory, backups }
  } catch (err) {
    logWarning(
      [`Could not scan ${directory} for Heroic backups:`, String(err)],
      LogPrefix.ImportExport
    )
    return { directory, backups: [] }
  }
}
