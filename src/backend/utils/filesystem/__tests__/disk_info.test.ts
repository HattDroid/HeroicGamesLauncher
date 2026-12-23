import { existsSync, mkdtempSync, readdirSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { getDiskInfo, isWritable } from 'backend/utils/filesystem'
import type { Path } from 'backend/schemas'

jest.mock('backend/logger', () => ({ logError: jest.fn() }))

describe('disk checks', () => {
  const folder = mkdtempSync(join(tmpdir(), 'zero test '))
  const missing = join(folder, 'new', 'game')
  afterAll(() => rmSync(folder, { recursive: true }))

  it('reads the space of the disk a folder is on', async () => {
    const { freeSpace, totalSpace } = await getDiskInfo(folder as Path)
    expect(freeSpace).toBeGreaterThan(0)
    expect(totalSpace).toBeGreaterThanOrEqual(freeSpace)
  })

  it('works for folders which do not exist yet', async () => {
    const existing = await getDiskInfo(folder as Path)
    const { totalSpace } = await getDiskInfo(missing as Path)
    expect(totalSpace).toBe(existing.totalSpace)
  })

  it('leaves nothing behind when testing if a folder is writable', async () => {
    await expect(isWritable(folder as Path)).resolves.toBe(true)
    await expect(isWritable(missing as Path)).resolves.toBe(true)
    expect(existsSync(missing)).toBe(false)
    expect(readdirSync(folder)).toEqual([])
  })
})
