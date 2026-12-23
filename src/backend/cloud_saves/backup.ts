import { createHash } from 'crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'graceful-fs'
import { dirname, join, relative, sep } from 'path'

import type { SaveBackupEntry } from 'common/types'
import { parseBackupDate } from 'common/utils'
import { GlobalConfig } from '../config'
import { logInfo, logWarning, LogPrefix } from 'backend/logger'

interface FileState {
  size: number
  mtimeMs: number
  hash?: string
}

interface BackupManifest {
  version: 1
  appName: string
  title: string
  location: string
  files: Record<string, FileState>
  createdAt: string
  stateHash?: string
}

interface SnapshotInfo {
  createdAt: string
  location: string
  changed?: string[]
  carried?: string[]
  deleted?: string[]
  stateHash?: string
}

type Snapshot = { dir: string; folderName: string; snapshot: SnapshotInfo }

/** Undefined if the file is missing or damaged */
function readJson<T>(...path: string[]): T | undefined {
  try {
    return JSON.parse(readFileSync(join(...path), 'utf-8')) as T
  } catch {
    return undefined
  }
}

const writeJson = (folder: string, name: string, data: unknown) =>
  writeFileSync(join(folder, name), JSON.stringify(data, null, 2))

const copy = (source: string, destination: string) => {
  mkdirSync(dirname(destination), { recursive: true })
  copyFileSync(source, destination)
}

const foldersIn = (folder: string) =>
  existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map(({ name }) => name)
    : []

const toPosixPath = (path: string) => path.split(sep).join('/')

const INVALID_FILENAME_CHARS = /[<>:"/\\|?*\p{Cc}]/gu

const GIGABYTE = 1024 * 1024 * 1024

export const getBackupFolderName = (
  title: string | undefined,
  appName: string
): string => {
  const sanitized = (title ?? '')
    .replace(INVALID_FILENAME_CHARS, '_')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 120)
  return sanitized || appName
}

const fileHash = (path: string) =>
  createHash('md5').update(readFileSync(path)).digest('hex')

const collectFileStats = (
  root: string,
  dir = root,
  files: Record<string, FileState> = {}
): Record<string, FileState> => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const absolute = join(dir, entry.name)
    if (entry.isDirectory()) {
      collectFileStats(root, absolute, files)
    } else if (entry.isFile()) {
      const { size, mtimeMs } = statSync(absolute)
      files[toPosixPath(relative(root, absolute))] = { size, mtimeMs }
    }
  }
  return files
}

/** Only hashes files which changed since the previous backup */
const collectFiles = (
  root: string,
  previous?: Record<string, FileState>
): Record<string, FileState> => {
  const files = collectFileStats(root)
  for (const [path, file] of Object.entries(files)) {
    const known = previous?.[path]
    file.hash =
      known?.hash && known.size === file.size && known.mtimeMs === file.mtimeMs
        ? known.hash
        : fileHash(join(root, path))
  }
  return files
}

const isDirectory = (path: string) =>
  statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false

const currentStateHashFromManifest = (
  location: string,
  manifest: BackupManifest | undefined
): string | undefined => {
  if (!manifest?.stateHash || !location || !isDirectory(location)) {
    return undefined
  }

  const current = collectFileStats(location)
  const isUnchanged =
    Object.keys(current).length === Object.keys(manifest.files).length &&
    !getChangedFiles(manifest.files, current).length
  return isUnchanged ? manifest.stateHash : undefined
}

const stateHash = (files: Record<string, FileState>): string =>
  createHash('md5')
    .update(
      Object.keys(files)
        .sort()
        .map((file) => `${file}:${files[file].hash ?? ''}`)
        .join('\n')
    )
    .digest('hex')

const locationStateHash = (
  location: string,
  previous?: Record<string, FileState>
): string | undefined => {
  if (!location || !isDirectory(location)) {
    return undefined
  }
  return stateHash(collectFiles(location, previous))
}

const readManifest = (dir: string) =>
  readJson<BackupManifest>(dir, 'manifest.json')

export const getChangedFiles = (
  previous: Record<string, FileState> | undefined,
  current: Record<string, FileState>
): string[] =>
  Object.keys(current).filter((file) => {
    const previousFile = previous?.[file]
    return (
      !previousFile ||
      previousFile.size !== current[file].size ||
      previousFile.mtimeMs !== current[file].mtimeMs
    )
  })

const sumStoredSaveSize = (dir: string, insideFiles = false): number => {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const absolute = join(dir, entry.name)
    if (entry.isDirectory()) {
      total += sumStoredSaveSize(
        absolute,
        insideFiles || entry.name === 'files'
      )
    } else if (insideFiles && entry.isFile()) {
      total += statSync(absolute).size
    }
  }
  return total
}

const storedFiles = ({ carried = [], changed = [] }: SnapshotInfo) => [
  ...carried,
  ...changed
]

const byDate = (a: Snapshot, b: Snapshot) =>
  (a.snapshot.createdAt ?? a.folderName).localeCompare(
    b.snapshot.createdAt ?? b.folderName
  )

const readSnapshots = (locationDir: string): Snapshot[] =>
  foldersIn(locationDir)
    .flatMap((folderName) => {
      const dir = join(locationDir, folderName)
      const snapshot = readJson<SnapshotInfo>(dir, 'snapshot.json')
      return snapshot ? [{ dir, folderName, snapshot }] : []
    })
    .sort(byDate)

/** Moves what only an old backup has into the one after it */
const carrySnapshot = (source: Snapshot, target: Snapshot) => {
  const changed = new Set(target.snapshot.changed ?? [])
  const carried = new Set(target.snapshot.carried ?? [])
  const deleted = new Set(target.snapshot.deleted ?? [])

  for (const file of storedFiles(source.snapshot)) {
    if (changed.has(file) || carried.has(file)) continue
    const sourceFile = join(source.dir, 'files', file)
    if (!existsSync(sourceFile)) continue
    copy(sourceFile, join(target.dir, 'files', file))
    carried.add(file)
  }

  for (const file of source.snapshot.deleted ?? []) {
    if (!changed.has(file)) deleted.add(file)
  }

  target.snapshot.carried = [...carried]
  target.snapshot.deleted = [...deleted]
  writeJson(target.dir, 'snapshot.json', target.snapshot)
}

const pruneBackups = (appBackupRoot: string, maxBytes: number) => {
  if (!existsSync(appBackupRoot)) return

  let total = sumStoredSaveSize(appBackupRoot)
  let snapshots = foldersIn(appBackupRoot)
    .flatMap((folder) => readSnapshots(join(appBackupRoot, folder)))
    .sort(byDate)

  while (total > maxBytes) {
    // The newest backup of each location stays
    const nextOf = ({ dir }: Snapshot, index: number) =>
      snapshots
        .slice(index + 1)
        .find((other) => dirname(other.dir) === dirname(dir))
    const target = snapshots.find(nextOf)
    if (!target) break

    carrySnapshot(target, nextOf(target, snapshots.indexOf(target))!)
    rmSync(target.dir, { recursive: true, force: true })
    snapshots = snapshots.filter((snapshot) => snapshot !== target)
    total = sumStoredSaveSize(appBackupRoot)
    logInfo(
      [
        'Removed old save backup',
        target.dir,
        'to stay within the backup size limit'
      ],
      LogPrefix.Backend
    )
  }

  if (total > maxBytes) {
    logWarning(
      ['Save backups for this game still exceed the size limit', `${total}`],
      LogPrefix.Backend
    )
  }
}

export const backupSaveLocations = ({
  appName,
  title,
  locations,
  backupRoot,
  maxBytes = GIGABYTE
}: {
  appName: string
  title?: string
  locations: string[]
  backupRoot: string
  maxBytes?: number
}): boolean => {
  let success = true
  const folderName = getBackupFolderName(title, appName)
  let appBackupRoot = join(backupRoot, folderName)

  // Another game with the same title
  const marker = readJson<{ appName?: string }>(appBackupRoot, 'app.json')
  if (marker?.appName && marker.appName !== appName) {
    appBackupRoot = join(backupRoot, `${folderName} (${appName})`)
  }

  for (const location of locations) {
    try {
      if (!location || !isDirectory(location)) continue

      const locationKey = createHash('md5')
        .update(location)
        .digest('hex')
        .slice(0, 8)
      const locationDir = join(appBackupRoot, locationKey)
      if (locationDir.startsWith(location)) continue

      const previous = readManifest(locationDir)
      const current = collectFiles(location, previous?.files)
      const currentStateHash = stateHash(current)
      const changed = getChangedFiles(previous?.files, current)
      const deleted = previous
        ? Object.keys(previous.files).filter((file) => !(file in current))
        : []

      if (!changed.length && !deleted.length) continue

      const createdAt = new Date().toISOString()
      const folderBase = join(locationDir, createdAt.replace(/[:.]/g, '-'))
      let snapshotDir = folderBase
      for (let suffix = 1; existsSync(snapshotDir); suffix++) {
        snapshotDir = `${folderBase}-${suffix}`
      }
      mkdirSync(snapshotDir, { recursive: true })
      for (const file of changed) {
        copy(join(location, file), join(snapshotDir, 'files', file))
      }

      const about = {
        createdAt,
        appName,
        title,
        location,
        stateHash: currentStateHash
      }
      writeJson(snapshotDir, 'snapshot.json', { ...about, changed, deleted })
      writeJson(locationDir, 'manifest.json', {
        version: 1,
        ...about,
        files: current
      })
      writeJson(appBackupRoot, 'app.json', { appName, title })
      logInfo(
        [
          'Backed up',
          `${changed.length}`,
          'changed save files for',
          appName,
          'to',
          snapshotDir
        ],
        LogPrefix.Backend
      )
    } catch (error) {
      success = false
      logWarning(
        ['Failed to back up saves in', location, `${error}`],
        LogPrefix.Backend
      )
    }
  }

  try {
    pruneBackups(appBackupRoot, maxBytes)
  } catch (error) {
    logWarning(
      ['Failed to prune save backups for', appName, `${error}`],
      LogPrefix.Backend
    )
  }

  return success
}

export const backupSaves = ({
  appName,
  title,
  locations,
  force = false
}: {
  appName: string
  title?: string
  locations: string[]
  force?: boolean
}): boolean => {
  try {
    if (!force && !GlobalConfig.get().getSettings().backupSaves) {
      return true
    }
    return backupSaveLocations({
      appName,
      title,
      locations,
      backupRoot: getBackupRoot(),
      maxBytes: getMaxBackupBytes()
    })
  } catch (error) {
    logWarning(
      ['Failed to back up saves for', appName, `${error}`],
      LogPrefix.Backend
    )
    return false
  }
}

const getBackupRoot = () =>
  join(GlobalConfig.get().getSettings().defaultInstallPath, 'Saves_Backup')

const getMaxBackupBytes = () => {
  const { maxSaveBackupSize } = GlobalConfig.get().getSettings()
  return Math.max(maxSaveBackupSize || 1, 1) * GIGABYTE
}

const findAppBackupFolders = (appName: string, backupRoot: string): string[] =>
  foldersIn(backupRoot)
    .map((folder) => join(backupRoot, folder))
    .filter(
      (folder) =>
        readJson<{ appName?: string }>(folder, 'app.json')?.appName === appName
    )

export const listSaveBackups = (
  appName: string,
  backupRoot: string
): SaveBackupEntry[] => {
  const entries: SaveBackupEntry[] = []

  for (const appDir of findAppBackupFolders(appName, backupRoot)) {
    const appFolder = relative(backupRoot, appDir)
    for (const locationKey of foldersIn(appDir)) {
      const locationDir = join(appDir, locationKey)
      const snapshots = readSnapshots(locationDir)
      if (!snapshots.length) continue

      const manifest = readManifest(locationDir)
      const location = snapshots[snapshots.length - 1].snapshot.location
      const currentHash = currentStateHashFromManifest(location, manifest)

      for (const { folderName, snapshot } of snapshots) {
        entries.push({
          id: [appFolder, locationKey, folderName].join('/'),
          createdAt:
            parseBackupDate(snapshot.createdAt)?.toISOString() ??
            snapshot.createdAt,
          location: snapshot.location,
          changed: snapshot.changed?.length ?? 0,
          deleted: snapshot.deleted?.length ?? 0,
          isCurrent:
            snapshot.stateHash && currentHash
              ? snapshot.stateHash === currentHash
              : undefined
        })
      }
    }
  }

  return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export const restoreSaveBackup = ({
  appName,
  title,
  backupId,
  backupRoot,
  currentLocations
}: {
  appName: string
  title?: string
  backupId: string
  backupRoot: string
  currentLocations?: string[]
}):
  | (SaveBackupEntry & { alreadyCurrent?: boolean; error?: string })
  | undefined => {
  const parts = backupId.split('/')
  if (
    parts.length !== 3 ||
    parts.some((part) => !part || part.includes('\\') || part.includes('..'))
  ) {
    return undefined
  }
  const [appFolder, locationKey, targetFolder] = parts

  const belongsToApp = findAppBackupFolders(appName, backupRoot).some(
    (appDir) => relative(backupRoot, appDir) === appFolder
  )
  if (!belongsToApp) return undefined

  const locationDir = join(backupRoot, appFolder, locationKey)
  const snapshots = readSnapshots(locationDir)
  const targetIndex = snapshots.findIndex(
    ({ folderName }) => folderName === targetFolder
  )
  const target = snapshots[targetIndex]?.snapshot
  if (!target?.location) return undefined

  const result = (
    extra: Partial<SaveBackupEntry> & {
      alreadyCurrent?: boolean
      error?: string
    }
  ) => ({
    id: backupId,
    createdAt: target.createdAt,
    location: target.location,
    changed: 0,
    deleted: 0,
    ...extra
  })

  const isIncomplete = snapshots
    .slice(0, targetIndex + 1)
    .some(({ dir, snapshot }) =>
      storedFiles(snapshot).some(
        (file) => !existsSync(join(dir, 'files', file))
      )
    )
  if (isIncomplete) {
    logWarning(
      ['Save backup is missing files, cannot restore', targetFolder],
      LogPrefix.Backend
    )
    return result({ error: 'backup-incomplete' })
  }

  let restoreLocation = target.location
  if (currentLocations?.length && !currentLocations.includes(restoreLocation)) {
    if (currentLocations.length > 1) {
      return result({ error: 'location-changed' })
    }
    restoreLocation = currentLocations[0]
    logInfo(
      ['Restoring backup into the current save location', restoreLocation],
      LogPrefix.Backend
    )
  }

  const manifest = readManifest(locationDir)
  const currentHash =
    currentStateHashFromManifest(restoreLocation, manifest) ??
    locationStateHash(restoreLocation, manifest?.files)
  if (
    restoreLocation === target.location &&
    target.stateHash &&
    currentHash &&
    target.stateHash === currentHash
  ) {
    return result({ location: restoreLocation, alreadyCurrent: true })
  }

  const safetyBackup = backupSaveLocations({
    appName,
    title,
    locations: [restoreLocation],
    backupRoot,
    maxBytes: getMaxBackupBytes()
  })
  if (!safetyBackup) {
    logWarning(
      ['Could not create a safety backup before restoring', targetFolder],
      LogPrefix.Backend
    )
    return result({ location: restoreLocation, error: 'backup-failed' })
  }

  const refreshed = readSnapshots(locationDir)
  const targetIndexAfter = refreshed.findIndex(
    ({ folderName }) => folderName === targetFolder
  )
  if (targetIndexAfter < 0) {
    logWarning(
      ['Save backup was pruned before it could be restored', targetFolder],
      LogPrefix.Backend
    )
    return result({ location: restoreLocation, error: 'backup-removed' })
  }

  // Where each file comes from in the end, or null if it did not exist then
  const files = new Map<string, string | null>()
  refreshed.forEach(({ dir, snapshot }, index) => {
    for (const file of storedFiles(snapshot)) {
      if (index <= targetIndexAfter) files.set(file, join(dir, 'files', file))
      else if (!files.has(file)) files.set(file, null)
    }
    if (index > targetIndexAfter) return
    snapshot.deleted?.forEach((file) => files.set(file, null))
  })

  // The manifest describes the folder the backup was made of
  const known =
    restoreLocation === target.location ? manifest?.files : undefined
  for (const [file, source] of files) {
    const destination = join(restoreLocation, file)
    if (source) {
      copy(source, destination)
      const { size, mtimeMs } = statSync(destination)
      if (known) known[file] = { size, mtimeMs }
    } else {
      rmSync(destination, { force: true })
      if (known) delete known[file]
    }
  }
  if (manifest && known) {
    manifest.stateHash = target.stateHash
    writeJson(locationDir, 'manifest.json', manifest)
  }

  logInfo(
    ['Restored save backup', targetFolder, 'for', appName],
    LogPrefix.Backend
  )

  return result({
    location: restoreLocation,
    changed: target.changed?.length ?? 0,
    deleted: target.deleted?.length ?? 0
  })
}

export const getSaveBackups = (appName: string): SaveBackupEntry[] =>
  listSaveBackups(appName, getBackupRoot())

export const getSaveBackupFolder = (appName: string): string => {
  const backupRoot = getBackupRoot()
  const [folder] = findAppBackupFolders(appName, backupRoot)
  return folder ?? backupRoot
}

export const restoreSaveBackupById = ({
  appName,
  title,
  backupId,
  currentLocations
}: {
  appName: string
  title?: string
  backupId: string
  currentLocations?: string[]
}): { status: 'done' | 'error'; error?: string; alreadyCurrent?: boolean } => {
  try {
    const restored = restoreSaveBackup({
      appName,
      title,
      backupId,
      backupRoot: getBackupRoot(),
      currentLocations
    })
    if (!restored) return { status: 'error', error: 'Backup not found' }
    if (restored.error) return { status: 'error', error: restored.error }
    return { status: 'done', alreadyCurrent: restored.alreadyCurrent }
  } catch (error) {
    return { status: 'error', error: `${error}` }
  }
}
