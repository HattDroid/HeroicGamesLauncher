import { shell } from 'electron'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

import { readGameFiles } from '../storeManagers/sideload/game_files'

jest.mock('electron', () => ({ shell: { readShortcutLink: jest.fn() } }))
const mockEnvironment = { isWindows: true, isMac: false }
jest.mock('backend/constants/environment', () => ({
  get isWindows() {
    return mockEnvironment.isWindows
  },
  get isMac() {
    return mockEnvironment.isMac
  }
}))

const folder = mkdtempSync(join(tmpdir(), 'zero-files-'))
afterAll(() => rmSync(folder, { recursive: true }))

const readShortcut = (shortcut: Partial<Electron.ShortcutDetails>) => {
  jest
    .mocked(shell.readShortcutLink)
    .mockReturnValue(shortcut as Electron.ShortcutDetails)
  return readGameFiles([join(folder, 'Game - Shortcut.lnk')])
}

describe('readGameFiles', () => {
  it('leaves out files that start nothing', async () => {
    expect(await readGameFiles(['/a/readme.txt', '/a/folder'])).toEqual([])
  })

  it('knows the programs of each system', async () => {
    const paths = [
      '/a/a.exe',
      '/a/b.lnk',
      '/a/c.sh',
      '/a/d.AppImage',
      '/a/e.app'
    ]
    const targets = async () =>
      (await readGameFiles(paths)).map(({ title }) => title).join('')
    expect(await targets()).toBe('ab')
    mockEnvironment.isWindows = false
    expect(await targets()).toBe('acd')
    mockEnvironment.isMac = true
    expect(await targets()).toBe('ace')
    Object.assign(mockEnvironment, { isWindows: true, isMac: false })
  })

  it('reads the address of a link', async () => {
    const path = join(folder, 'Watch Dogs.url')
    writeFileSync(path, '[InternetShortcut]\r\nURL=uplay://launch/1/0\r\n')
    expect(await readGameFiles([path])).toEqual([
      { target: 'uplay://launch/1/0', title: 'Watch Dogs' }
    ])
  })

  it('keeps the program of a plain shortcut', async () => {
    expect(await readShortcut({ target: '/g/game.exe', cwd: '/g' })).toEqual([
      { target: '/g/game.exe', title: 'Game' }
    ])
  })

  it('keeps shortcuts that do more than starting a program', async () => {
    const path = join(folder, 'Game - Shortcut.lnk')
    for (const shortcut of [
      { target: '/g/game.exe', args: '-dx12' },
      { target: '/g/game.exe', cwd: '/other' },
      { target: '' }
    ]) {
      expect((await readShortcut(shortcut))[0].target).toBe(path)
    }
  })
})
