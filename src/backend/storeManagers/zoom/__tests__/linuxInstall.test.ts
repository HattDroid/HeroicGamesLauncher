import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'graceful-fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { ZoomDownloadFile } from 'common/types/zoom'
import { applyLinuxGameFiles } from '../helpers'

const file = (id: string, filename: string): ZoomDownloadFile => ({
  id,
  name: filename,
  filename,
  size: '1 GB',
  total_size: 1024
})

const ok = { stdout: '', stderr: '' }

describe('applyLinuxGameFiles', () => {
  let root: string
  let installPath: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'zoom-linux-'))
    installPath = join(root, 'game')
    mkdirSync(installPath)
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('keeps the executable found before a patch adds a second folder', async () => {
    const run = async (gameFile: ZoomDownloadFile) => {
      if (gameFile.id === 'base') {
        mkdirSync(join(installPath, 'base'))
        writeFileSync(join(installPath, 'base', 'start.sh'), '')
      } else {
        mkdirSync(join(installPath, 'patch'))
      }
      return ok
    }

    const result = await applyLinuxGameFiles(
      [file('base', 'base.tar.xz'), file('patch', 'patch.tar.xz')],
      installPath,
      run,
      () => undefined
    )

    expect(result.executable).toBe(join(installPath, 'base', 'start.sh'))
    expect(result.error).toBeUndefined()
  })

  it('resolves start.sh for a non-tar installer instead of the download', async () => {
    const result = await applyLinuxGameFiles(
      [file('run', 'installer.run')],
      installPath,
      async () => {
        writeFileSync(join(installPath, 'start.sh'), '')
        return ok
      },
      () => undefined
    )

    expect(result.executable).toBe(join(installPath, 'start.sh'))
  })

  it('reports no executable when no file provides a start script', async () => {
    mkdirSync(join(installPath, 'base'))

    const result = await applyLinuxGameFiles(
      [file('base', 'base.tar.xz')],
      installPath,
      async () => ok,
      () => undefined
    )

    expect(result.executable).toBeUndefined()
    expect(result.error).toBeUndefined()
  })

  it('stops when a game file fails', async () => {
    const second = jest.fn(async () => ok)
    const result = await applyLinuxGameFiles(
      [file('base', 'base.tar.xz'), file('patch', 'patch.tar.xz')],
      installPath,
      async (gameFile) =>
        gameFile.id === 'base'
          ? { stdout: '', stderr: '', error: 'boom' }
          : second(),
      () => undefined
    )

    expect(result.error).toBe('boom')
    expect(second).not.toHaveBeenCalled()
  })
})
