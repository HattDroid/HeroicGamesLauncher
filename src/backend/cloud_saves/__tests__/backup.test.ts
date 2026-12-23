import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'graceful-fs'
import { tmpdir } from 'os'
import { join } from 'path'

import {
  backupSaveLocations,
  getBackupFolderName,
  getChangedFiles,
  listSaveBackups,
  restoreSaveBackup
} from '../backup'

jest.mock('../../config', () => ({
  GlobalConfig: {
    get: () => ({
      getSettings: () => ({ backupSaves: true, defaultInstallPath: '/tmp' })
    })
  }
}))
jest.mock('backend/logger', () => ({
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Backend: 'Backend' }
}))

const directories: string[] = []

const makeDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'heroic-saves-'))
  directories.push(dir)
  return dir
}

const snapshots = (backupRoot: string, folderName: string) => {
  const locationKey = readdirSync(join(backupRoot, folderName), {
    withFileTypes: true
  }).find((entry) => entry.isDirectory())?.name as string
  const locationDir = join(backupRoot, folderName, locationKey)
  return {
    locationDir,
    dirs: readdirSync(locationDir)
      .filter((entry) => entry !== 'manifest.json')
      .sort()
  }
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 5))

let saveDir: string
let backupRoot: string

beforeEach(() => {
  saveDir = makeDir()
  backupRoot = makeDir()
})

const write = (name: string, data: string) =>
  writeFileSync(join(saveDir, name), data)

const read = (name: string, dir = saveDir) =>
  readFileSync(join(dir, name), 'utf-8')

const list = () => listSaveBackups('Game', backupRoot)

const backup = (maxBytes?: number) =>
  backupSaveLocations({
    appName: 'Game',
    title: 'Title',
    locations: [saveDir],
    backupRoot,
    maxBytes
  })

const restore = (backupId: string, currentLocations?: string[]) =>
  restoreSaveBackup({
    appName: 'Game',
    title: 'Title',
    backupId,
    backupRoot,
    currentLocations
  })

afterAll(() => {
  for (const dir of directories) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('getChangedFiles', () => {
  test('returns everything on the first backup', () => {
    expect(
      getChangedFiles(undefined, {
        'a.sav': { size: 1, mtimeMs: 1 }
      })
    ).toEqual(['a.sav'])
  })

  test('returns only new or modified files', () => {
    const previous = {
      'a.sav': { size: 1, mtimeMs: 1 },
      'b.sav': { size: 1, mtimeMs: 1 }
    }
    expect(
      getChangedFiles(previous, {
        'a.sav': { size: 1, mtimeMs: 1 },
        'b.sav': { size: 2, mtimeMs: 2 },
        'c.sav': { size: 1, mtimeMs: 1 }
      })
    ).toEqual(['b.sav', 'c.sav'])
  })
})

describe('backupSaveLocations', () => {
  test('stores only what changed between backups', () => {
    mkdirSync(join(saveDir, 'sub'))
    write('a.sav', 'first save')
    writeFileSync(join(saveDir, 'sub', 'b.sav'), 'nested save')

    backup()

    const first = snapshots(backupRoot, 'Title')
    expect(first.dirs).toHaveLength(1)
    expect(
      existsSync(join(first.locationDir, first.dirs[0], 'files', 'a.sav'))
    ).toBe(true)
    expect(
      existsSync(
        join(first.locationDir, first.dirs[0], 'files', 'sub', 'b.sav')
      )
    ).toBe(true)

    write('a.sav', 'second save with more data')
    backup()

    const second = snapshots(backupRoot, 'Title')
    expect(second.dirs).toHaveLength(2)
    const latest = second.dirs[1]
    expect(existsSync(join(second.locationDir, latest, 'files', 'a.sav'))).toBe(
      true
    )
    expect(
      existsSync(join(second.locationDir, latest, 'files', 'sub', 'b.sav'))
    ).toBe(false)
    expect(
      JSON.parse(
        readFileSync(join(second.locationDir, latest, 'snapshot.json'), 'utf-8')
      ).changed
    ).toEqual(['a.sav'])
  })

  test('records deletions and skips unchanged saves', () => {
    write('a.sav', 'a')
    write('b.sav', 'b')

    backup()
    backup()
    expect(snapshots(backupRoot, 'Title').dirs).toHaveLength(1)

    rmSync(join(saveDir, 'b.sav'))
    backup()

    const stored = snapshots(backupRoot, 'Title')
    expect(stored.dirs).toHaveLength(2)
    const latest = stored.dirs[1]
    const snapshot = JSON.parse(
      readFileSync(join(stored.locationDir, latest, 'snapshot.json'), 'utf-8')
    )
    expect(snapshot.deleted).toEqual(['b.sav'])
    expect(snapshot.changed).toEqual([])
  })
})

describe('getBackupFolderName', () => {
  test('sanitizes characters that are invalid in folder names', () => {
    expect(getBackupFolderName('DOOM 3: BFG Edition', 'app')).toBe(
      'DOOM 3_ BFG Edition'
    )
    expect(getBackupFolderName('A/B\\C', 'app')).toBe('A_B_C')
  })

  test('falls back to the app name when the title is unusable', () => {
    expect(getBackupFolderName(undefined, 'app')).toBe('app')
    expect(getBackupFolderName('  ..  ', 'app')).toBe('app')
  })
})

describe('backupSaveLocations with game titles', () => {
  test('stores backups under the game title', () => {
    write('a.sav', 'a')

    backupSaveLocations({
      appName: 'abc123',
      title: 'My Game: Deluxe',
      locations: [saveDir],
      backupRoot
    })

    const folder = getBackupFolderName('My Game: Deluxe', 'abc123')
    expect(folder).toBe('My Game_ Deluxe')
    expect(snapshots(backupRoot, folder).dirs).toHaveLength(1)
  })

  test('backs up a folder whose name starts like the one of the backups', () => {
    const parent = makeDir()
    const saves = join(parent, 'Saves')
    mkdirSync(saves)
    writeFileSync(join(saves, 'a.sav'), 'a')
    const root = join(parent, 'Saves_Backup')

    backupSaveLocations({
      appName: 'app',
      title: 'Game',
      locations: [saves],
      backupRoot: root
    })

    expect(existsSync(join(root, 'Game'))).toBe(true)
  })

  test('avoids colliding when two games share the same title', () => {
    const saveA = makeDir()
    const saveB = makeDir()
    writeFileSync(join(saveA, 'a.sav'), 'a')
    writeFileSync(join(saveB, 'b.sav'), 'b')

    backupSaveLocations({
      appName: 'appA',
      title: 'Shared',
      locations: [saveA],
      backupRoot
    })
    backupSaveLocations({
      appName: 'appB',
      title: 'Shared',
      locations: [saveB],
      backupRoot
    })

    expect(existsSync(join(backupRoot, 'Shared'))).toBe(true)
    expect(existsSync(join(backupRoot, 'Shared (appB)'))).toBe(true)
  })
})

describe('listSaveBackups and restoreSaveBackup', () => {
  test('lists backups newest first and restores an older snapshot', async () => {
    write('a.sav', 'first')
    backup()

    await pause()
    write('a.sav', 'second')
    backup()

    const backups = list()
    expect(backups).toHaveLength(2)
    expect(backups[0].createdAt > backups[1].createdAt).toBe(true)

    const restored = restore(backups[1].id)
    expect(restored).toBeTruthy()
    expect(read('a.sav')).toBe('first')
  })

  test('restores files that were deleted from the save folder', async () => {
    write('a.sav', 'a')
    write('b.sav', 'b')
    backup()

    await pause()
    rmSync(join(saveDir, 'b.sav'))
    backup()

    const backups = list()
    const withDeletion = backups.find((backup) => backup.deleted > 0)
    expect(withDeletion).toBeTruthy()
    expect(backups[0].deleted).toBe(1)

    restore(backups[1].id)
    expect(read('b.sav')).toBe('b')
  })
})

describe('backup retention', () => {
  test('removes superseded versions to stay within the size limit', () => {
    write('a.sav', 'a'.repeat(400))
    backup(600)

    write('a.sav', 'b'.repeat(400))
    backup(600)

    const backups = list()
    expect(backups).toHaveLength(1)

    restore(backups[0].id)
    expect(read('a.sav')).toBe('b'.repeat(400))
  })

  test('keeps the newest snapshot even when it exceeds the limit', () => {
    write('a.sav', 'a'.repeat(400))
    backup(100)

    expect(list()).toHaveLength(1)
  })

  test('carries unchanged files into the next snapshot when pruning', () => {
    write('big.sav', 'b'.repeat(600))
    write('small.sav', 's'.repeat(10))
    backup()

    write('big.sav', 'B'.repeat(600))
    write('c.sav', 'c'.repeat(10))
    backup(700)

    const backups = list()
    expect(backups).toHaveLength(1)

    rmSync(join(saveDir, 'big.sav'))
    rmSync(join(saveDir, 'small.sav'))
    rmSync(join(saveDir, 'c.sav'))
    restore(backups[0].id)
    expect(read('big.sav')).toBe('B'.repeat(600))
    expect(read('c.sav')).toBe('c'.repeat(10))
    expect(read('small.sav')).toBe('s'.repeat(10))
  })
})

describe('backup state hashes', () => {
  test('marks only the backup that matches the current saves', () => {
    write('a.sav', 'a')
    backup()

    expect(list()[0].isCurrent).toBe(true)

    write('a.sav', 'changed outside of a backup')
    expect(list().every((backup) => backup.isCurrent !== true)).toBe(true)
  })

  test('does not restore or create a snapshot when the state matches', () => {
    write('a.sav', 'a')
    backup()

    const backups = list()
    const restored = restore(backups[0].id)

    expect(restored?.alreadyCurrent).toBe(true)
    expect(list()).toHaveLength(backups.length)
  })

  test('marks the restored backup as current', async () => {
    write('a.sav', 'first')
    backup()

    await pause()
    write('a.sav', 'second')
    backup()

    const backups = list()
    expect(backups).toHaveLength(2)
    const older = backups[1]

    restore(older.id)

    const restored = list().find((backup) => backup.id === older.id)
    expect(restored?.isCurrent).toBe(true)
    expect(read('a.sav')).toBe('first')
  })
})

describe('backup safety', () => {
  test('does not throw when the backup folder cannot be created', () => {
    const root = makeDir()
    const blocked = join(root, 'blocked')
    write('a.sav', 'a')
    writeFileSync(blocked, 'not a directory')

    let result = true
    expect(() => {
      result = backupSaveLocations({
        appName: 'Game',
        title: 'Title',
        locations: [saveDir],
        backupRoot: join(blocked, 'nested')
      })
    }).not.toThrow()
    expect(result).toBe(false)
  })
})

describe('restore safety', () => {
  test('removes files created after the restored snapshot', async () => {
    write('a.sav', 'a')
    backup()

    await pause()
    write('new.sav', 'new')
    backup()

    const backups = list()
    restore(backups[1].id)

    expect(existsSync(join(saveDir, 'new.sav'))).toBe(false)
    expect(read('a.sav')).toBe('a')
  })

  test('reports an incomplete backup instead of restoring it', () => {
    write('a.sav', 'a')
    backup()

    const [saved] = list()
    rmSync(join(backupRoot, ...saved.id.split('/'), 'files', 'a.sav'))

    const restored = restore(saved.id)
    expect(restored?.error).toBe('backup-incomplete')
  })

  test('rejects backup ids from another game or with path traversal', () => {
    write('a.sav', 'a')
    backup()

    const [saved] = list()
    expect(
      restoreSaveBackup({
        appName: 'Other',
        title: 'Title',
        backupId: saved.id,
        backupRoot
      })
    ).toBeUndefined()
    expect(restore('../../etc/passwd')).toBeUndefined()
  })
})

describe('restore into the current location', () => {
  test('uses the current save location when it changed', () => {
    const newSaveDir = makeDir()
    write('a.sav', 'a')
    backup()

    const [saved] = list()
    const restored = restore(saved.id, [newSaveDir])

    expect(restored?.error).toBeUndefined()
    expect(read('a.sav', newSaveDir)).toBe('a')
  })

  test('refuses to guess between multiple current locations', () => {
    const otherDir = makeDir()
    write('a.sav', 'a')
    backup()

    const [saved] = list()
    const restored = restore(saved.id, [otherDir, join(otherDir, 'second')])

    expect(restored?.error).toBe('location-changed')
  })
})
