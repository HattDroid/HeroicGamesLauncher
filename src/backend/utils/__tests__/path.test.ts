import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

describe('searchForExecutableOnPath', () => {
  const originalPlatform = process.platform
  const originalPath = process.env.PATH
  const originalPathExt = process.env.PATHEXT
  let folder: string

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'zero-path-'))
    writeFileSync(join(folder, 'powershell.exe'), '')
    process.env.PATH = folder
    process.env.PATHEXT = '.com;.exe'
    Object.defineProperty(process, 'platform', { value: 'win32' })
    jest.resetModules()
  })

  afterEach(() => {
    rmSync(folder, { recursive: true })
    process.env.PATH = originalPath
    if (originalPathExt === undefined) delete process.env.PATHEXT
    else process.env.PATHEXT = originalPathExt
    Object.defineProperty(process, 'platform', { value: originalPlatform })
  })

  it('finds Windows executables without their extension', async () => {
    const { searchForExecutableOnPath } = await import('../path')
    expect(await searchForExecutableOnPath('powershell')).toBe(
      join(folder, 'powershell.exe')
    )
    expect(await searchForExecutableOnPath('powershell.exe')).toBe(
      join(folder, 'powershell.exe')
    )
    expect(await searchForExecutableOnPath('missing')).toBeNull()
  })
})
