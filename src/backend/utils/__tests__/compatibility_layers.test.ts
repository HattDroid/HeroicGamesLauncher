import {
  getDefaultWine,
  getWineExecs,
  getWineLibs
} from '../compatibility_layers'
import { mkdirSync, mkdtempSync, rmSync } from 'graceful-fs'
import { join } from 'path'
import { tmpdir } from 'os'
import child_process from 'child_process'

jest.mock('../../logger')

describe('getDefaultWine', () => {
  test('return wine not found', () => {
    const expected = {
      bin: '',
      name: 'Default Wine - Not Found',
      type: 'wine'
    }
    jest.spyOn(child_process, 'execSync').mockImplementation(() => {
      throw new Error()
    })
    const result = getDefaultWine()
    expect(result).toEqual(expected)
  })

  test('return list with one default wine', () => {
    // spy on the execSync calling which wine and returning /usr/bin/wine
    jest.spyOn(child_process, 'execSync').mockImplementation((command) => {
      if (command === 'which wine') {
        return '/usr/bin/wine\n'
      } else if (command === 'wine --version') {
        return 'wine-6.0 (Staging)\n'
      }
      throw new Error('Unexpected command')
    })

    const result = getDefaultWine()
    expect(result.bin).toBe('/usr/bin/wine')
    expect(result.name).toBe('wine-6.0 (Staging)')
    expect(result.type).toBe('wine')
  })
})

describe('files next to a Wine build', () => {
  const folder = mkdtempSync(join(tmpdir(), 'zero-wine-'))
  const wineBin = join(folder, 'bin/wine')
  afterAll(() => rmSync(folder, { recursive: true }))

  it('are empty when they do not exist', () => {
    expect(getWineLibs(wineBin)).toEqual({ lib: '', lib32: '' })
    expect(getWineExecs(wineBin).wineserver).toBe('')
  })

  it('are found when they exist', () => {
    const lib = join(folder, 'lib64')
    const lib32 = join(folder, 'lib')
    const wineserver = join(folder, 'bin/wineserver')
    for (const path of [lib, lib32, wineserver]) {
      mkdirSync(path, { recursive: true })
    }
    expect(getWineLibs(wineBin)).toEqual({ lib, lib32 })
    expect(getWineExecs(wineBin).wineserver).toBe(wineserver)
  })
})
