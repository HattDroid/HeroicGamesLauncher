import {
  parseBackupDate,
  toIntlLocale,
  getSavePathFingerprint
} from 'common/utils'
import { resolveEpicTemplate, extractWinePath } from '../paths'

describe('parseBackupDate', () => {
  test('parses ISO timestamps', () => {
    expect(parseBackupDate('2026-11-15T22:01:43.587Z')?.toISOString()).toBe(
      '2026-11-15T22:01:43.587Z'
    )
  })

  test('parses legacy sanitized timestamps', () => {
    expect(parseBackupDate('2026-11-15T22-01-43-587Z')?.toISOString()).toBe(
      '2026-11-15T22:01:43.587Z'
    )
    expect(parseBackupDate('2026-11-15T22-01-43-587Z-1')?.toISOString()).toBe(
      '2026-11-15T22:01:43.587Z'
    )
  })

  test('returns undefined for unknown formats', () => {
    expect(parseBackupDate('yesterday')).toBeUndefined()
  })
})

describe('toIntlLocale', () => {
  test('accepts underscore locale tags', () => {
    expect(toIntlLocale('pt_BR')).toBe('pt-BR')
    expect(toIntlLocale('en')).toBe('en')
  })

  test('falls back to english for unsupported tags', () => {
    expect(toIntlLocale('not-a-locale')).toBe('en')
  })
})

const vars = {
  installPath: '/games/Game',
  accountId: 'account-id',
  home: '/home/user',
  appData: '/home/user/Library/Application Support',
  documents: '/home/user/Documents',
  windows: false
}

describe('resolveEpicTemplate', () => {
  test('resolves install dir and account id', () => {
    expect(resolveEpicTemplate('{installdir}/Saves/{epicid}', vars)).toBe(
      '/games/Game/Saves/account-id'
    )
  })

  test('resolves windows placeholders for wine prefixes', () => {
    const windows = { ...vars, windows: true }
    expect(
      resolveEpicTemplate(
        '{userprofile}/Documents/My Games/{appdata}/Game',
        windows
      )
    ).toBe('%USERPROFILE%/Documents/My Games/%LOCALAPPDATA%/Game')
  })

  test('resolves native host paths', () => {
    expect(
      resolveEpicTemplate('{appdata}/Game/{userdir}/{userlibrary}', vars)
    ).toBe(
      '/home/user/Library/Application Support/Game//home/user/Documents//home/user/Library'
    )
  })

  test('keeps unknown placeholders untouched', () => {
    expect(resolveEpicTemplate('{unknown}/saves', vars)).toBe('{unknown}/saves')
  })
})

const gameInfo = {
  install: { install_path: '/games/heroic/Game', platform: 'windows' }
} as unknown as Parameters<typeof getSavePathFingerprint>[0]

const settings = {
  winePrefix: '/prefixes/game',
  wineVersion: { bin: '/proton', name: 'Proton - GE-Proton9', type: 'proton' }
} as unknown as Parameters<typeof getSavePathFingerprint>[1]

describe('getSavePathFingerprint', () => {
  test('is stable for the same configuration', () => {
    expect(getSavePathFingerprint(gameInfo, settings)).toBe(
      getSavePathFingerprint({ ...gameInfo }, { ...settings })
    )
  })

  test('changes when the prefix changes', () => {
    expect(
      getSavePathFingerprint(gameInfo, {
        ...settings,
        winePrefix: '/prefixes/other'
      })
    ).not.toBe(getSavePathFingerprint(gameInfo, settings))
  })

  test('can ignore the wine configuration', () => {
    const wineSettings = {
      ...settings,
      wineVersion: {
        bin: '/wine',
        name: 'Wine - Wine-GE',
        type: 'wine' as const
      }
    }
    expect(getSavePathFingerprint(gameInfo, wineSettings, false)).toBe(
      getSavePathFingerprint(gameInfo, settings, false)
    )
  })

  test('changes when the wine version type changes', () => {
    expect(
      getSavePathFingerprint(gameInfo, {
        ...settings,
        wineVersion: { bin: '/wine', name: 'Wine - Wine-GE', type: 'wine' }
      })
    ).not.toBe(getSavePathFingerprint(gameInfo, settings))
  })

  test('changes when the game is installed elsewhere', () => {
    expect(
      getSavePathFingerprint(
        { install: { install_path: '/games/other', platform: 'windows' } },
        settings
      )
    ).not.toBe(getSavePathFingerprint(gameInfo, settings))
  })
})

describe('extractWinePath', () => {
  test('returns a clean unix path', () => {
    expect(extractWinePath('/home/user/.wine/drive_c/test\n', 'unix')).toBe(
      '/home/user/.wine/drive_c/test'
    )
  })

  test('strips ansi codes and the umu status suffix', () => {
    expect(
      extractWinePath(
        '\x1b[0m/home/user/saves/My Games/Game\x1b[0m\nCommand exited with status: 0\n',
        'unix'
      )
    ).toBe('/home/user/saves/My Games/Game')
  })

  test('picks the path when other lines are mixed in', () => {
    expect(
      extractWinePath(
        'info: something\n/home/user/saves\nwarning: noise\n',
        'unix'
      )
    ).toBe('/home/user/saves')
  })

  test('returns an empty string when there is no valid path', () => {
    expect(extractWinePath('command not found\n', 'unix')).toBe('')
    expect(extractWinePath('Z:\\home\\user\\saves\n', 'win')).toBe(
      'Z:\\home\\user\\saves'
    )
    expect(extractWinePath('nothing\n', 'win')).toBe('')
  })
})
