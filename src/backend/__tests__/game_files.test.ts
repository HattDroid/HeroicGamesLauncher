import { shell } from 'electron'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

import { readGameFiles } from '../storeManagers/sideload/game_files'

jest.mock('electron', () => ({ shell: { readShortcutLink: jest.fn() } }))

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
