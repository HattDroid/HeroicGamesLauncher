import { replacePathPrefix } from '../portable'

describe('replacePathPrefix', () => {
  const json = (path: string) => JSON.stringify({ path })

  it('moves paths below the folder', () => {
    expect(
      replacePathPrefix(json('E:\\Heroic\\Games\\A'), 'E:\\Heroic', 'F:\\H')
    ).toBe(json('F:\\H\\Games\\A'))
    expect(
      replacePathPrefix(json('E:/Heroic/Games/A'), 'E:\\Heroic', 'F:\\H')
    ).toBe(json('F:/H/Games/A'))
  })

  it('leaves similar folders alone', () => {
    const other = json('E:\\Heroic Games\\A')
    expect(replacePathPrefix(other, 'E:\\Heroic', 'F:\\H')).toBe(other)
  })

  it('moves a whole drive', () => {
    expect(replacePathPrefix(json('E:\\Games\\A'), 'E:\\', 'F:\\')).toBe(
      json('F:\\Games\\A')
    )
  })
})
