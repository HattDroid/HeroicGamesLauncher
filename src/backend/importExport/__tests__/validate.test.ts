import AdmZip from 'adm-zip'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

const tmpRoot = mkdtempSync(join(tmpdir(), 'heroic-validate-test-'))

jest.mock('backend/logger', () => ({
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  logError: jest.fn(),
  logDebug: jest.fn(),
  LogPrefix: { ImportExport: 'ImportExport' }
}))
const mockWineStore = {
  get: jest.fn()
}
jest.mock('backend/wine/manager/utils', () => ({
  wineDownloaderInfoStore: mockWineStore
}))

import { validateBackup } from '../validate'
import { BACKUP_FORMAT_VERSION, BACKUP_PATHS } from '../constants'

const addJson = (zip: AdmZip, path: string, data: unknown) => {
  zip.addFile(path, Buffer.from(JSON.stringify(data, null, 2), 'utf-8'))
}

const { libraryCache } = BACKUP_PATHS

/** Validates a backup with these files */
const validate = (
  files: Record<string, unknown>,
  manifest: Record<string, unknown> | null = {}
) => {
  const zip = new AdmZip()
  if (manifest) {
    addJson(zip, BACKUP_PATHS.manifest, {
      formatVersion: BACKUP_FORMAT_VERSION,
      createdAt: '2026-04-24T10:00:00.000Z',
      heroicVersion: '9.9.9',
      platform: process.platform,
      stages: [
        'globalSettings',
        'perGameSettings',
        'credentials',
        'libraryCache',
        'wineMetadata'
      ],
      counts: {
        perGameSettings: 1,
        installedGames: { legendary: 1 },
        credentials: { legendary: true, gog: false, nile: false, zoom: false },
        fixesIncluded: false,
        themesIncluded: false,
        wineVersions: 2,
        sideloadGames: 0
      },
      ...manifest
    })
  }
  for (const [path, data] of Object.entries(files)) addJson(zip, path, data)

  const path = join(tmpRoot, 'backup.zip')
  zip.writeZip(path)
  return validateBackup(path)
}

describe('validateBackup', () => {
  afterAll(() => {
    rmSync(tmpRoot, { recursive: true, force: true })
  })

  beforeEach(() => {
    mockWineStore.get.mockReturnValue([
      { version: 'Wine-GE-1', isInstalled: false },
      { version: 'Wine-GE-3', isInstalled: true }
    ])
  })

  it('surfaces broken install/prefix paths, credential details and wine version issues', () => {
    const report = validate({
      [BACKUP_PATHS.globalSettings.config]: {
        version: 'v0',
        defaultSettings: { winePrefix: '/does/not/exist' }
      },
      [`${BACKUP_PATHS.perGameSettings.dir}game1.json`]: {
        game1: { winePrefix: '/does/not/exist/prefix' },
        version: 'v0.1',
        explicit: ['winePrefix']
      },
      [libraryCache.legendaryLibrary]: {
        library: [{ app_name: 'game1', title: 'Game One' }]
      },
      [libraryCache.legendaryInstalled]: {
        game1: { app_name: 'game1', install_path: '/does/not/exist/game1' }
      },
      [BACKUP_PATHS.credentials.legendaryUser]: {
        account_id: 'abc',
        displayName: 'Test User'
      },
      [BACKUP_PATHS.wineMetadata.store]: {
        'wine-releases': [
          { version: 'Wine-GE-1', isInstalled: true },
          { version: 'Wine-GE-2', isInstalled: true }
        ]
      }
    })

    expect(report.ok).toBe(true)
    expect(report.manifest.heroicVersion).toBe('9.9.9')
    expect(report.perGameAppNames).toContain('game1')
    expect(report.gameTitles.game1).toMatchObject({
      title: 'Game One',
      runner: 'legendary'
    })
    expect(report.pathIssues).toContainEqual(
      expect.objectContaining({
        appName: 'game1',
        installBroken: true,
        prefixBroken: true
      })
    )
    expect(report.credentials).toContainEqual(
      expect.objectContaining({
        runner: 'legendary',
        present: true,
        displayName: 'Test User'
      })
    )
    // Only the first one is known here, so only that one can be downloaded
    for (const [version, downloadable] of [
      ['Wine-GE-1', true],
      ['Wine-GE-2', false]
    ]) {
      expect(report.missingWineVersions).toContainEqual(
        expect.objectContaining({ version, downloadable })
      )
    }
  })

  it('fails when the manifest is missing', () => {
    const report = validate({ 'nothing.json': {} }, null)
    expect(report.ok).toBe(false)
    expect(report.errors.length).toBeGreaterThan(0)
  })

  it('rejects a future format version', () => {
    const formatVersion = BACKUP_FORMAT_VERSION + 99
    expect(validate({}, { formatVersion }).ok).toBe(false)
  })

  it('lists games whose install paths exist on disk under installedOK', () => {
    const report = validate(
      {
        [libraryCache.legendaryLibrary]: {
          library: [
            { app_name: 'alive', title: 'Alive Game' },
            { app_name: 'dead', title: 'Dead Game' }
          ]
        },
        [libraryCache.legendaryInstalled]: {
          alive: { app_name: 'alive', install_path: tmpRoot },
          dead: { app_name: 'dead', install_path: '/does/not/exist/gone' }
        }
      },
      { stages: ['libraryCache'] }
    )

    expect(report.installedOK.map((g) => g.appName)).toEqual(['alive'])
    expect(report.pathIssues.map((i) => i.appName)).toEqual(['dead'])
  })
})
