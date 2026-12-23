import { join } from 'path'
import { tmpdir } from 'os'
import { mkdtempSync, readFileSync, rmSync } from 'graceful-fs'
import { axiosClient } from 'backend/utils'
import { downloadFile } from 'backend/wine/runtimes/runtimes'
import { describeSkipOnWindows } from 'backend/__tests__/skip'

jest.mock('backend/logger')

const testUrl =
  'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/releases/download/v2.3.9/Heroic-2.3.9.AppImage'
const testTarFilePath = join(__dirname, 'test_data/TestArchive.tar.xz')

afterEach(jest.restoreAllMocks)

describeSkipOnWindows('downloadFile', () => {
  it('Success', async () => {
    const expectedData = readFileSync(testTarFilePath)

    jest.spyOn(axiosClient, 'get').mockResolvedValue({
      status: 200,
      data: expectedData
    })

    const folder = mkdtempSync(join(tmpdir(), 'zero-'))
    const file = join(folder, 'someFile')
    await expect(downloadFile(testUrl, file)).resolves.toBeUndefined()
    expect(readFileSync(file)).toEqual(expectedData)

    // A folder can't be written to
    await expect(downloadFile(testUrl, folder)).rejects.toThrow(
      'Failed to save downloaded data to file'
    )
    rmSync(folder, { recursive: true })
  })

  it('Axios error', async () => {
    expect.assertions(1)

    jest.spyOn(axiosClient, 'get').mockRejectedValue({
      toJSON: () => '{ "message": "Some error message" }'
    })

    await expect(downloadFile(testUrl, '')).rejects.toEqual(
      Error(
        `Failed to download ${testUrl}: { "message": "Some error message" }`
      )
    )
  })

  it('HTTP error', async () => {
    expect.assertions(1)

    jest.spyOn(axiosClient, 'get').mockResolvedValue({
      status: 404,
      data: {}
    })
    await expect(downloadFile(testUrl, '')).rejects.toEqual(
      Error(`Failed to download ${testUrl}: HTTP error code 404`)
    )
  })
})
