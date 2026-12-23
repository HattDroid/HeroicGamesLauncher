import type { Type } from 'common/types'
import { axiosClient } from 'backend/utils'
import { logError } from 'backend/logger'
import { getAvailableVersions } from '../downloader'

jest.mock('backend/logger')

const originalArch = Object.getOwnPropertyDescriptor(process, 'arch')!
beforeAll(() => Object.defineProperty(process, 'arch', { value: 'x64' }))
afterAll(() => Object.defineProperty(process, 'arch', originalArch))

const RELEASES_URL =
  'https://api.github.com/repos/GloriousEggroll/proton-ge-custom/releases'

const release = (tag_name: string) => ({
  tag_name,
  published_at: '2021-08-28T00:00:00Z',
  html_url: `https://example.invalid/${tag_name}`,
  assets: ['sha512sum', 'tar.xz'].map((type) => ({
    name: `${tag_name}-x86_64.${type}`,
    browser_download_url: `https://example.invalid/${tag_name}-x86_64.${type}`,
    size: 123
  }))
})

describe('getAvailableVersions', () => {
  test.each<[Type, string[]]>([
    ['GE-Proton', ['GE-Proton-latest', '6.16-GE-2-LoL', '6.16-1']],
    [
      'Wine-Crossover',
      ['Wine-Crossover-latest', 'Wine-6.16-GE-2-LoL', 'Wine-6.16-1']
    ],
    // These releases have no staging archive
    ['Wine-Staging-macOS', []]
  ])('lists the releases of %s', async (type, versions) => {
    jest
      .spyOn(axiosClient, 'get')
      .mockResolvedValue({ data: ['6.16-GE-2-LoL', '6.16-1'].map(release) })

    const releases = await getAvailableVersions([type], 100)

    expect(releases.map(({ version }) => version)).toEqual(versions)
    // The latest entry is not one of the special builds
    expect(releases[0]?.download).toBe(releases[2]?.download)
    expect(logError).not.toBeCalled()
  })

  test('has no versions when the request fails', async () => {
    const get = jest.spyOn(axiosClient, 'get').mockRejectedValue('404')

    await expect(getAvailableVersions(['GE-Proton'], 100)).resolves.toEqual([])
    expect(get).toBeCalledWith(`${RELEASES_URL}?per_page=100`)
    expect(logError).toBeCalledWith(
      Error(
        `Could not fetch available releases from ${RELEASES_URL} with error:\n 404`
      ),
      'WineDownloader'
    )
  })
})
