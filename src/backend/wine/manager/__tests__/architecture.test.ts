import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ReleasesInfo, WineVersionInfo } from 'common/types'
import { getAvailableVersions } from '../downloader/main'
import {
  updateWineListsIfOutdated,
  updateWineVersionInfos,
  wineDownloaderInfoStore
} from '../utils'

jest.mock('backend/logger')
jest.mock('backend/ipc')
jest.mock('../downloader/main', () => ({
  getAvailableVersions: jest.fn(),
  installVersion: jest.fn()
}))

const originalArch = Object.getOwnPropertyDescriptor(process, 'arch')!
const entry = (arch: string): WineVersionInfo => ({
  version: 'cachyos-11.0-20260703-slr',
  type: 'Proton-CachyOS',
  date: '2026-09-01',
  download: `https://example.invalid/proton-cachyos-${arch}.tar.xz`,
  checksum: `https://example.invalid/proton-cachyos-${arch}.sha512sum`,
  downsize: 123,
  disksize: 0,
  release_notes_link: 'https://example.invalid/release',
  installDir: '',
  isInstalled: false,
  hasUpdate: false
})

const setReleases = (...releases: WineVersionInfo[]) =>
  wineDownloaderInfoStore.set('wine-releases', releases)
const getReleases = () => wineDownloaderInfoStore.get('wine-releases', [])
const setAvailable = (...releases: WineVersionInfo[]) =>
  jest.mocked(getAvailableVersions).mockResolvedValue(releases)
const refresh = () => updateWineVersionInfos(true, ['Proton-CachyOS'])

let installDir = ''
beforeEach(() => {
  installDir = mkdtempSync(join(tmpdir(), 'zero-compat-test-'))
  Object.defineProperty(process, 'arch', { value: 'arm64' })
  wineDownloaderInfoStore.clear()
})

afterEach(() => {
  rmSync(installDir, { recursive: true, force: true })
  Object.defineProperty(process, 'arch', originalArch)
  wineDownloaderInfoStore.clear()
})

test('refresh replaces stale versioned download URLs', async () => {
  setReleases(entry('x86_64'))
  setAvailable(entry('arm64'))
  await refresh()
  expect(getReleases()).toEqual([
    entry('arm64')
  ])
})

test('refresh preserves installed state and marks changed artifacts for update', async () => {
  setReleases(
    {
      ...entry('x86_64'),
      installDir,
      isInstalled: true,
      disksize: 456
    }
  )
  setAvailable(entry('arm64'))
  await refresh()
  expect(getReleases()).toEqual([
    {
      ...entry('arm64'),
      installDir,
      isInstalled: true,
      disksize: 456,
      hasUpdate: true
    }
  ])
})

test('an empty fetch preserves compatible cache entries and unrelated providers', async () => {
  const unrelated = {
    ...entry('arm64'),
    version: 'other',
    type: 'Wine-Crossover' as const
  }
  setReleases(entry('arm64'), unrelated)
  setAvailable()
  await refresh()
  expect(getReleases()).toEqual([
    entry('arm64'),
    unrelated
  ])
})

test('an installed artifact without a checksum is marked for update when its URL changes', async () => {
  setReleases(
    {
      ...entry('x86_64'),
      checksum: '',
      installDir,
      isInstalled: true
    }
  )
  setAvailable({ ...entry('arm64'), checksum: '' })
  await refresh()
  expect(getReleases()[0]).toMatchObject({
    download: entry('arm64').download,
    installDir,
    isInstalled: true,
    hasUpdate: true
  })
})

test('refresh does not replace another provider with the same version label', async () => {
  const unrelated = { ...entry('arm64'), type: 'Wine-Crossover' as const }
  setReleases(unrelated)
  setAvailable(entry('arm64'))
  await refresh()
  expect(getReleases()).toEqual([
    unrelated,
    entry('arm64')
  ])
})

test('cached reads omit incompatible uninstalled downloads', async () => {
  setReleases(entry('x86_64'))
  await expect(updateWineVersionInfos()).resolves.toEqual([])
  expect(getReleases()).toEqual([])
})

test('cached reads drop uninstalled macOS releases without a download URL', async () => {
  // Shape of a stale entry seen in the wild: no download, no downsize
  const stale = {
    version: 'Wine-11.0_1',
    type: 'Wine-Staging-macOS' as const,
    date: '2026-04-16',
    disksize: 0,
    release_notes_link: 'https://example.invalid/release'
  } as WineVersionInfo
  const valid = { ...entry('arm64'), type: 'Wine-Staging-macOS' as const }
  setReleases(stale, valid)
  await expect(updateWineVersionInfos()).resolves.toEqual([valid])
  expect(getReleases()).toEqual([valid])
})

const currentReleases = {
  'ge-proton': { tag: 'GE-Proton11-6', published_at: '2026-09-01T00:00:00Z' },
  'proton-cachyos': {
    tag: 'cachyos-11.0-20260703-slr',
    published_at: '2026-09-01T00:00:00Z'
  }
} as ReleasesInfo

test.each([
  ['arm64', 'x86_64', 'arm64'],
  ['x64', 'arm64', 'x86_64']
])(
  'startup refreshes incompatible cached URLs on %s without a newer release',
  async (hostArch, oldArch, newArch) => {
    Object.defineProperty(process, 'arch', { value: hostArch })
    const latest = (arch: string) => ({
      ...entry(arch),
      version: 'Proton-CachyOS-latest'
    })
    setReleases(latest(oldArch))
    setAvailable(latest(newArch))

    await updateWineListsIfOutdated(currentReleases)

    expect(getAvailableVersions).toHaveBeenCalledWith(['Proton-CachyOS'], 50)
    expect(getReleases()).toEqual([
      latest(newArch)
    ])
  }
)

test('startup does not refetch a current compatible catalog', async () => {
  setReleases(
    { ...entry('arm64'), version: 'Proton-CachyOS-latest' }
  )
  await updateWineListsIfOutdated(currentReleases)
  expect(getAvailableVersions).not.toHaveBeenCalled()
})

test('startup still refreshes a compatible catalog when a newer release exists', async () => {
  setReleases(
    {
      ...entry('arm64'),
      version: 'Proton-CachyOS-latest',
      date: '2026-08-01'
    }
  )
  setAvailable(entry('arm64'))
  await updateWineListsIfOutdated(currentReleases)
  expect(getAvailableVersions).toHaveBeenCalledWith(['Proton-CachyOS'], 50)
})

test('startup leaves a missing catalog lazy', async () => {
  await updateWineListsIfOutdated(currentReleases)
  expect(getAvailableVersions).not.toHaveBeenCalled()
})
