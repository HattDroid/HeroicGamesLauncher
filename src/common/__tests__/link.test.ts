import { isLink, isStoreApp } from '../utils'

describe('isLink', () => {
  it.each([
    'uplay://launch/16232/1',
    'steam://rungameid/220',
    'com.epicgames.launcher://apps/x?action=launch',
    'shell:AppsFolder\\Name_8wekyb3d8bbwe!App',
    'Microsoft.OpusPG_8wekyb3d8bbwe!OpusRelease'
  ])('accepts %s', (target) => {
    expect(isLink(target)).toBe(true)
  })

  it.each([
    '',
    'C:\\Games\\game.exe',
    'D:/Games/start game.bat',
    '\\\\server\\games\\game.exe',
    '/home/games/game'
  ])('takes "%s" as a file', (target) => {
    expect(isLink(target)).toBe(false)
  })
})

it('tells a Store app from a link', () => {
  expect(isStoreApp('Microsoft.OpusPG_8wekyb3d8bbwe!OpusRelease')).toBe(true)
  expect(isStoreApp('uplay://launch/16232/1')).toBe(false)
})
