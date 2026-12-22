import {
  installLanguageArgs as gogLanguageArgs,
  clientIdFromManifest,
  parseGOGCloudStorage,
  productToGameInfo
} from '../gog/metadata'
import { type GOGClientsResponse, ProductsEndpointData } from 'common/types/gog'
import {
  decodeFlightHtml,
  extractChunkUrls,
  extractJsonAfter,
  parseActionId,
  parseFlightPayload
} from '../humble_bundle/flight'
import {
  pickLaunchCandidate,
  type ButlerdVerdictCandidate
} from '../itchio/executables'
import { extractItchioScreenshots } from '../itchio/screenshots'
import { formatEpicTags } from '../legendary/thirdParty'
import {
  dlcSelectionArgs,
  dryRunDlcs,
  dryRunLanguages,
  installLanguageArgs,
  toSteamApiLanguage,
  syncDirectionFromArg
} from '../steam/helpers'
import {
  aureliaPrefixArgs,
  buildAureliaLaunchOptions,
  quoteToken,
  steamToolPrefix,
  isGptkRunner,
  selectSteamRuntimeRunner
} from '../steam/launch_options'
import {
  type WineInstallation,
  Runner,
  runnerCapabilities,
  supportsCapability
} from 'common/types'
import {
  MAX_SCREENSHOTS,
  buildScreenshots,
  getEpicScreenshots,
  getGogScreenshots,
  getSteamScreenshots,
  getUrlScreenshots,
  isSafeImageUrl
} from '../storeManagerCommon/screenshots'
import { readFileSync } from 'fs'
import {
  carryZoomSelection,
  hasSelectedGameFile,
  isInstallableZoomFile,
  selectedZoomFileGroups,
  shouldShowZoomCollections,
  zoomFilesBytes,
  zoomSelectionDefaults
} from 'common/zoomFiles'
import {
  resolveZoomInstallSelection,
  installerLookupError,
  missingInstallersError,
  remapInstallPath,
  withInstallPath
} from '../zoom/helpers'
import { ZoomDownloadFile } from 'common/types/zoom'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'graceful-fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  findStartScript,
  linuxInstallerPath,
  resolveStartScript
} from '../zoom/install'
import { extractZoomScreenshots } from '../zoom/screenshots'

describe('gogLanguageArgs', () => {
  it('passes a GOG language code', () => {
    expect(gogLanguageArgs('en-US')).toEqual(['--lang', 'en-US'])
    expect(gogLanguageArgs('pl-PL')).toEqual(['--lang', 'pl-PL'])
  })

  it.each([undefined, ''])('skips %p', (value) => {
    expect(gogLanguageArgs(value)).toEqual([])
  })
})

const response = {
  content: {
    Windows: {
      overlay: { supported: true },
      cloudStorage: {
        enabled: true,
        locations: [{ name: 'main', location: '<?INSTALL?>/Saves' }]
      }
    },
    MacOS: {
      overlay: { supported: false },
      cloudStorage: { enabled: false, locations: [] }
    },
    cloudStorage: { quota: 0 },
    bases: []
  }
} as unknown as GOGClientsResponse

describe('parseGOGCloudStorage', () => {
  test('reads the locations for the given platform', () => {
    expect(parseGOGCloudStorage(response, 'Windows')).toEqual({
      enabled: true,
      locations: [{ name: 'main', location: '<?INSTALL?>/Saves' }]
    })
    expect(parseGOGCloudStorage(response, 'MacOS')).toEqual({
      enabled: false,
      locations: []
    })
  })

  test('returns undefined for malformed responses', () => {
    expect(parseGOGCloudStorage(undefined, 'Windows')).toBeUndefined()
    expect(
      parseGOGCloudStorage({ content: {} } as GOGClientsResponse, 'Windows')
    ).toBeUndefined()
  })
})

describe('parseGOGCloudStorage (Spec Ops: The Line)', () => {
  test('keeps the documents based save location', () => {
    const specOps = {
      content: {
        Windows: {
          overlay: { supported: true },
          cloudStorage: {
            enabled: true,
            locations: [
              {
                name: 'saves',
                location:
                  '<?DOCUMENTS?>/My Games/SpecOps-TheLine/SRGame/SaveData'
              }
            ]
          }
        },
        MacOS: {
          overlay: { supported: false },
          cloudStorage: { enabled: false, locations: [] }
        },
        cloudStorage: { quota: 0 },
        bases: []
      }
    } as unknown as GOGClientsResponse

    expect(parseGOGCloudStorage(specOps, 'Windows')).toEqual({
      enabled: true,
      locations: [
        {
          name: 'saves',
          location: '<?DOCUMENTS?>/My Games/SpecOps-TheLine/SRGame/SaveData'
        }
      ]
    })
  })
})

describe('clientIdFromManifest', () => {
  test('only accepts gogdl v2 manifests', () => {
    expect(clientIdFromManifest({ version: 2, clientId: 'abc' })).toBe('abc')
    expect(
      clientIdFromManifest({ version: 1, clientId: 'abc' })
    ).toBeUndefined()
    expect(clientIdFromManifest({ version: 2 })).toBeUndefined()
  })
})

describe('productToGameInfo', () => {
  it('maps product API metadata into a usable GOG library entry', () => {
    const product = {
      id: 1971477531,
      title: '  GWENT: The Witcher Card Game  ',
      game_type: 'game',
      is_installable: true,
      images: {
        background: '//images.example/background.jpg',
        logo: '//images.example/logo.jpg',
        icon: '//images.example/icon.png',
        sidebarIcon: '//images.example/sidebar.png'
      },
      content_system_compatibility: {
        windows: true,
        osx: false,
        linux: true
      },
      description: {
        lead: 'Short description',
        full: 'Full description',
        whats_cool_about_it: ''
      }
    } as ProductsEndpointData

    expect(productToGameInfo(product, '1971477531')).toMatchObject({
      runner: 'gog',
      app_name: '1971477531',
      title: 'GWENT: The Witcher Card Game',
      art_cover: 'https://images.example/logo.jpg',
      art_square: 'https://images.example/icon.png',
      art_background: 'https://images.example/background.jpg',
      art_icon: 'https://images.example/icon.png',
      installable: true,
      is_mac_native: false,
      is_linux_native: true,
      availablePlatforms: ['linux', 'Windows'],
      extra: {
        about: {
          description: 'Full description',
          shortDescription: 'Short description'
        }
      }
    })
  })

  it('marks non-game products as DLC and keeps absolute image URLs', () => {
    const product = {
      id: 42,
      title: 'Expansion',
      game_type: 'dlc',
      is_installable: false,
      images: {
        background: 'https://images.example/background.jpg',
        logo: 'https://images.example/logo.jpg',
        icon: 'https://images.example/icon.png',
        sidebarIcon: 'https://images.example/sidebar.png'
      },
      content_system_compatibility: {
        windows: true,
        osx: true,
        linux: false
      }
    } as ProductsEndpointData

    expect(productToGameInfo(product)).toMatchObject({
      app_name: '42',
      title: 'Expansion',
      art_cover: 'https://images.example/logo.jpg',
      art_square: 'https://images.example/icon.png',
      install: { is_dlc: true },
      installable: false,
      is_mac_native: true,
      is_linux_native: false,
      availablePlatforms: ['Mac', 'Windows']
    })
  })
})

const LIST_RESPONSE = [
  '0:{"a":"$@1","q":"","i":false,"b":"build"}',
  '1:{"results":[{"id":"ent-1","contentId":"creatorcrate","title":"CreatorCrate","type":"download_drm_free","deliveryMethods":["download"]}],"pagination":{"page":1,"totalPages":1,"totalDocs":1},"success":true}',
  ''
].join('\n')

describe('humble flight parsing', () => {
  test('parses the first payload line of a server action response', () => {
    const payload = parseFlightPayload(LIST_RESPONSE) as {
      results: Array<{ contentId: string }>
    }
    expect(payload.results[0].contentId).toBe('creatorcrate')
  })

  test('returns undefined when there is no payload line', () => {
    expect(parseFlightPayload('0:{"a":1}\n')).toBeUndefined()
  })

  test('decodes the RSC push chunks embedded in the HTML', () => {
    const html =
      '<script>self.__next_f.push([1,"{\\"userLibraryItem\\":{\\"id\\":\\"ent-1\\"}}"])</script>'
    expect(decodeFlightHtml(html)).toBe('{"userLibraryItem":{"id":"ent-1"}}')
  })

  test('extracts a nested JSON object after a key', () => {
    const flight =
      'prefix "userLibraryItem":{"id":"ent-1","entitlements":{"downloads":[{"downloads":[{"key":"creatorcrate_windows"}]}]}} suffix'
    const item = extractJsonAfter(flight, '"userLibraryItem":') as {
      entitlements: { downloads: Array<{ downloads: Array<{ key: string }> }> }
    }
    expect(item.entitlements.downloads[0].downloads[0].key).toBe(
      'creatorcrate_windows'
    )
  })

  test('handles braces and quotes inside JSON strings', () => {
    const flight =
      '"userLibraryItem":{"title":"Game {Deluxe} \\"Edition\\"","n":1}'
    expect(extractJsonAfter(flight, '"userLibraryItem":')).toEqual({
      title: 'Game {Deluxe} "Edition"',
      n: 1
    })
  })

  test('extracts unique Next.js chunk URLs from the HTML', () => {
    const html =
      '<script src="/_next/static/chunks/04sdu4-lyxis-.js"></script>' +
      '<script src="/_next/static/chunks/04sdu4-lyxis-.js"></script>' +
      '<script src="/_next/static/chunks/abc123.js"></script>'
    expect(extractChunkUrls(html)).toEqual([
      'https://www.humblebundle.com/_next/static/chunks/04sdu4-lyxis-.js',
      'https://www.humblebundle.com/_next/static/chunks/abc123.js'
    ])
  })

  test('reads the action id from a minified server reference', () => {
    const js =
      'let rE=(0,a0.createServerReference)("70f364767af6abd107c2d1235b65e1fbe110458dd3",a0.callServer,void 0,a0.findSourceMapURL,"getSignedUrlsForEntitlements");'
    expect(parseActionId(js, 'getSignedUrlsForEntitlements')).toBe(
      '70f364767af6abd107c2d1235b65e1fbe110458dd3'
    )
  })
})

function candidate(
  path: string,
  flavor: string | undefined,
  size = 100,
  depth = 0
): ButlerdVerdictCandidate {
  return { path, flavor, size, depth }
}

const pick = (
  candidates: ButlerdVerdictCandidate[],
  key: 'linux' | 'osx' | 'windows' = 'linux'
) => pickLaunchCandidate({ candidates }, key)

describe('pickLaunchCandidate on Linux', () => {
  it('picks the native binary over larger data files', () => {
    const picked = pick([
      candidate('game-data.pck', undefined, 5000),
      candidate('game', 'linux', 1200)
    ])

    expect(picked?.path).toBe('game')
  })

  it('picks a script over larger data and ignores html', () => {
    const picked = pick([
      candidate('index.html', 'html', 9000),
      candidate('game-data.pck', undefined, 5000),
      candidate('start.sh', 'script', 200, 0),
      candidate('tools/build.sh', 'script', 900, 2)
    ])

    expect(picked?.path).toBe('start.sh')
  })

  it('picks a script reported through scriptInfo', () => {
    const picked = pick([
      candidate('game-data.pck', undefined, 5000),
      {
        ...candidate('start', 'script', 200, 0),
        scriptInfo: { interpreter: 'sh' }
      }
    ])

    expect(picked?.path).toBe('start')
  })

  it('prefers a native binary over a script', () => {
    const picked = pick([
      candidate('start.sh', 'script', 2000),
      candidate('game', 'linux', 1000)
    ])

    expect(picked?.path).toBe('game')
  })

  it('skips the Unity debug players in favor of the game binary', () => {
    const picked = pick([
      {
        ...candidate('UnityPlayer_s.debug', 'linux', 41306552),
        linuxInfo: { symbols: true }
      },
      {
        ...candidate('LinuxPlayer_s.debug', 'linux', 16064),
        linuxInfo: { symbols: true }
      },
      candidate('ALightLongGoneInstrumental.x86_64', 'linux', 14744)
    ])

    expect(picked?.path).toBe('ALightLongGoneInstrumental.x86_64')
  })

  it('skips debug files even without the symbols flag', () => {
    const picked = pick([
      candidate('UnityPlayer_s.debug', 'linux', 41306552),
      candidate('game', 'linux', 14744)
    ])

    expect(picked?.path).toBe('game')
  })

  it('returns undefined when only debug players are reported', () => {
    expect(
      pick([
        {
          ...candidate('UnityPlayer_s.debug', 'linux', 41306552),
          linuxInfo: { symbols: true }
        }
      ])
    ).toBeUndefined()
  })

  it('returns undefined when there is no launchable flavor', () => {
    const picked = pick([
      candidate('index.html', 'html', 9000),
      candidate('game-data.pck', undefined, 5000),
      candidate('setup.exe', 'windows', 1000),
      candidate('Game.app', 'app-macos', 8000)
    ])

    expect(picked).toBeUndefined()
  })

  it('does not pick a script without .sh or scriptInfo', () => {
    expect(
      pick([
        candidate('launcher', 'script', 1000),
        candidate('game-data.pck', undefined, 5000)
      ])
    ).toBeUndefined()

    expect(
      pick([
        candidate('launcher', 'script', 1000),
        candidate('game.jar', 'jar', 500)
      ])?.path
    ).toBe('game.jar')
  })

  it('falls back to a jar or love bundle, not to larger game data', () => {
    expect(
      pick([
        candidate('game.jar', 'jar', 4000),
        candidate('game-data.pck', undefined, 5000)
      ])?.path
    ).toBe('game.jar')
    expect(
      pick([
        candidate('game-data.pck', undefined, 5000),
        candidate('game.love', 'love', 4000)
      ])?.path
    ).toBe('game.love')
  })

  it('returns undefined for a missing or empty verdict', () => {
    expect(pickLaunchCandidate(undefined, 'linux')).toBeUndefined()
    expect(pickLaunchCandidate({ candidates: [] }, 'linux')).toBeUndefined()
  })
})

describe('pickLaunchCandidate on Windows and macOS', () => {
  it('keeps the Windows native pick and skips auxiliary executables', () => {
    const picked = pick(
      [
        candidate('UnityCrashHandler64.exe', 'windows', 9000),
        candidate('Game.exe', 'windows', 1000),
        candidate('readme.txt', undefined, 5000)
      ],
      'windows'
    )

    expect(picked?.path).toBe('Game.exe')
  })

  it('keeps the macOS native pick', () => {
    const picked = pick(
      [
        candidate('Game.app', 'app-macos', 9000),
        candidate('Game', 'macos', 1000)
      ],
      'osx'
    )

    expect(picked?.path).toBe('Game')
  })
})

const IMG = 'https://img.itch.zone/aW1hZ2UvNTExMzA0LzI5MTIwOTQucG5n'

describe('extractItchioScreenshots', () => {
  it('reads the gallery anchors and derives the thumbnails', () => {
    const html = `
      <div class="formatted_description">
        <p>About the game</p>
        <div class="screenshot_list">
          <a href="${IMG}/original/uI3Z5J.png" data-image_lightbox="true" target="_blank">
            <img src="${IMG}/347x500/uI3Z5J.png" />
          </a>
          <a href="${IMG}2/original/wmjUTW.jpg" data-image_lightbox="true">
            <img src="${IMG}2/347x500/wmjUTW.jpg" />
          </a>
        </div>
        <p>More text</p>
      </div>
    `

    expect(extractItchioScreenshots(html)).toEqual([
      {
        full: `${IMG}/original/uI3Z5J.png`,
        thumbnail: `${IMG}/347x500/uI3Z5J.png`
      },
      {
        full: `${IMG}2/original/wmjUTW.jpg`,
        thumbnail: `${IMG}2/347x500/wmjUTW.jpg`
      }
    ])
  })

  it('returns an empty gallery when the game has no screenshots', () => {
    expect(
      extractItchioScreenshots('<div class="formatted_description">…</div>')
    ).toEqual([])
  })

  it('keeps only https images and drops duplicates', () => {
    const html = `<div class="screenshot_list">
      <a href="http://img.itch.zone/insecure.png"></a>
      <a href="https://img.itch.zone/same.png"></a>
      <a href="https://img.itch.zone/same.png"></a>
    </div>`

    expect(extractItchioScreenshots(html)).toEqual([
      { full: 'https://img.itch.zone/same.png' }
    ])
  })

  it('decodes html entities in the image urls', () => {
    const html =
      '<div class="screenshot_list"><a href="https://img.itch.zone/a.png?x=1&amp;y=2"></a></div>'

    expect(extractItchioScreenshots(html)).toEqual([
      { full: 'https://img.itch.zone/a.png?x=1&y=2' }
    ])
  })
})

describe('formatEpicTags', () => {
  test('turns Epic tag codes into sentence case', () => {
    expect(formatEpicTags(['PUZZLE', 'INDIE'])).toEqual(['Puzzle', 'Indie'])
  })

  test('joins multi-word codes with spaces', () => {
    expect(formatEpicTags(['SINGLE_PLAYER', 'ROGUE_LITE'])).toEqual([
      'Single player',
      'Rogue lite'
    ])
  })

  test('keeps known acronyms in upper case', () => {
    expect(formatEpicTags(['RPG', 'ACTION_RPG', 'FPS'])).toEqual([
      'RPG',
      'Action RPG',
      'FPS'
    ])
  })

  test('drops duplicates, empty values and non-string entries', () => {
    expect(formatEpicTags(['ACTION', 'action', '', '  ', 42, null])).toEqual([
      'Action'
    ])
  })

  test('returns an empty list when tags are missing or not an array', () => {
    expect(formatEpicTags(undefined)).toEqual([])
    expect(formatEpicTags('ACTION')).toEqual([])
  })
})

describe('dryRunDlcs', () => {
  it('is empty for older Aurelia', () => {
    expect(dryRunDlcs({})).toEqual([])
  })

  it('keeps owned and unknown DLCs with their sizes', () => {
    expect(
      dryRunDlcs({
        dlcs: [
          {
            app_id: 2,
            name: 'Expansion',
            download_size: 3,
            disk_size: 4,
            owned: true
          },
          {
            app_id: 5,
            name: null,
            download_size: 1,
            disk_size: 1,
            owned: null
          },
          {
            app_id: 6,
            name: 'Not owned',
            download_size: 1,
            disk_size: 1,
            owned: false
          }
        ]
      })
    ).toEqual([
      { app_name: '2', title: 'Expansion', download_size: 3, disk_size: 4 },
      { app_name: '5', title: '5', download_size: 1, disk_size: 1 }
    ])
  })
})

describe('dlcSelectionArgs', () => {
  it('passes nothing when no DLC is skipped', () => {
    expect(dlcSelectionArgs(['2', '5'])).toEqual([])
    expect(dlcSelectionArgs([], [])).toEqual([])
  })

  it('lists the kept DLCs', () => {
    expect(dlcSelectionArgs(['2', '5'], ['6'])).toEqual(['--dlcs', '2,5'])
  })

  it('skips all DLCs when none are kept', () => {
    expect(dlcSelectionArgs([], ['2', '5'])).toEqual(['--skip-dlcs'])
  })
})

describe('toSteamApiLanguage', () => {
  it.each([
    ['en-US', 'english'],
    ['de', 'german'],
    ['pt_BR', 'brazilian'],
    ['pt-PT', 'portuguese'],
    ['zh-CN', 'schinese'],
    ['zh_Hant', 'tchinese'],
    ['es-419', 'latam'],
    ['es', 'spanish'],
    ['ko', 'koreana'],
    ['nb-NO', 'norwegian'],
    ['xx', 'english']
  ])('maps %s to %s', (code, steam) => {
    expect(toSteamApiLanguage(code)).toBe(steam)
  })
})

describe('dryRunLanguages', () => {
  it('is empty without a language list', () => {
    expect(dryRunLanguages({})).toBeUndefined()
    expect(dryRunLanguages({ languages: [] })).toBeUndefined()
  })

  it('sorts the list and adds display locales', () => {
    expect(
      dryRunLanguages({
        languages: ['schinese', 'english', 'german', 'latam', 'klingon'],
        default_language: 'english',
        installed_language: null
      })
    ).toEqual({
      languages: ['english', 'german', 'klingon', 'latam', 'schinese'],
      default_language: 'english',
      installed_language: undefined,
      language_locales: {
        english: 'en',
        german: 'de',
        klingon: 'klingon',
        latam: 'es-419',
        schinese: 'zh-Hans'
      }
    })
  })

  it('drops a default or current language not in the list', () => {
    const result = dryRunLanguages({
      languages: ['english', 'french'],
      default_language: 'german',
      installed_language: 'french'
    })
    expect(result?.default_language).toBeUndefined()
    expect(result?.installed_language).toBe('french')
  })
})

describe('installLanguageArgs', () => {
  it('passes a Steam language name', () => {
    expect(installLanguageArgs('german')).toEqual(['--language', 'german'])
    expect(installLanguageArgs('thai')).toEqual(['--language', 'thai'])
  })

  it.each([undefined, '', 'en-US', 'de', 'pt_BR', 'English'])(
    'skips %p',
    (value) => {
      expect(installLanguageArgs(value)).toEqual([])
    }
  )
})

describe('quoteToken', () => {
  it('leaves plain words alone', () => {
    expect(quoteToken('-windowed')).toBe('-windowed')
    expect(quoteToken('/usr/bin/gamemoderun')).toBe('/usr/bin/gamemoderun')
  })

  it('quotes spaces, quotes and empty words', () => {
    expect(quoteToken('two words')).toBe("'two words'")
    expect(quoteToken("it's")).toBe("'it'\\''s'")
    expect(quoteToken('')).toBe("''")
    expect(quoteToken('$HOME')).toBe("'$HOME'")
  })
})

describe('buildAureliaLaunchOptions', () => {
  it('is empty without settings', () => {
    expect(buildAureliaLaunchOptions({ env: {}, wrappers: [] })).toEqual({
      line: '',
      skippedEnv: []
    })
  })

  it('passes plain game arguments without a marker', () => {
    const { line } = buildAureliaLaunchOptions({
      env: {},
      wrappers: [],
      launcherArgs: '-novid -name "Big Bob"'
    })
    expect(line).toBe("-novid -name 'Big Bob'")
  })

  it('puts env and wrappers before the marker, arguments after', () => {
    const { line } = buildAureliaLaunchOptions({
      env: { DXVK_HUD: 'fps', PATH_EXTRA: '/a b' },
      wrappers: ['gamescope', '-w', '1280', '--', '/usr/bin/gamemoderun'],
      launcherArgs: '-dev'
    })
    expect(line).toBe(
      "DXVK_HUD=fps PATH_EXTRA='/a b' gamescope -w 1280 -- /usr/bin/gamemoderun %command% -dev"
    )
  })

  it('keeps a Steam-style line from the arguments field', () => {
    const { line } = buildAureliaLaunchOptions({
      env: { A: '1' },
      wrappers: ['mangohud'],
      launcherArgs: 'strace -f %command% +map test'
    })
    expect(line).toBe('A=1 mangohud strace -f %command% +map test')
  })

  it('puts plain arguments after Heroic wrappers', () => {
    const { line } = buildAureliaLaunchOptions({
      env: {},
      wrappers: ['/usr/bin/gamemoderun'],
      launcherArgs: '-novid +fps_max 144'
    })
    expect(line).toBe('/usr/bin/gamemoderun %command% -novid +fps_max 144')
  })

  it('moves leading user env in front of gamescope', () => {
    const { line } = buildAureliaLaunchOptions({
      env: { DXVK_HUD: 'fps' },
      wrappers: ['gamescope', '-f', '--'],
      launcherArgs: 'PROTON_LOG=1 %command%'
    })
    expect(line).toBe('DXVK_HUD=fps PROTON_LOG=1 gamescope -f -- %command%')
  })

  it('keeps user wrappers and arguments in order', () => {
    const { line } = buildAureliaLaunchOptions({
      env: { A: '1', PROTON_LOG: '0' },
      wrappers: ['gamescope', '--', '/usr/bin/gamemoderun'],
      launcherArgs: 'PROTON_LOG=1 B=2 strace -f %command% -dev +map test'
    })
    expect(line).toBe(
      'A=1 PROTON_LOG=1 B=2 gamescope -- /usr/bin/gamemoderun strace -f %command% -dev +map test'
    )
  })

  it('keeps an assignment after a user wrapper as its argument', () => {
    const { line } = buildAureliaLaunchOptions({
      env: {},
      wrappers: ['mangohud'],
      launcherArgs: 'env X=1 %command%'
    })
    expect(line).toBe('mangohud env X=1 %command%')
  })

  it('requotes user values with spaces', () => {
    const { line } = buildAureliaLaunchOptions({
      env: { HEROIC: 'a b' },
      wrappers: ['gamescope', '--'],
      launcherArgs:
        'MY_VAR="two words" "OTHER=it\'s" "/opt/my tools/wrap" %command% -name \'Big Bob\''
    })
    expect(line).toBe(
      "HEROIC='a b' MY_VAR='two words' OTHER='it'\\''s' gamescope -- '/opt/my tools/wrap' %command% -name 'Big Bob'"
    )
  })

  it('joins Heroic and user DLL overrides', () => {
    const { line } = buildAureliaLaunchOptions({
      env: { WINEDLLOVERRIDES: 'winmm=n,b' },
      wrappers: [],
      launcherArgs: 'WINEDLLOVERRIDES="dinput8=n,b" %command%'
    })
    expect(line).toBe("WINEDLLOVERRIDES='winmm=n,b;dinput8=n,b' %command%")
  })

  it('passes a lone user marker through', () => {
    const { line } = buildAureliaLaunchOptions({
      env: {},
      wrappers: [],
      launcherArgs: 'FOO=1 %command%'
    })
    expect(line).toBe('FOO=1 %command%')
  })

  it('skips environment names Aurelia would not accept', () => {
    const { line, skippedEnv } = buildAureliaLaunchOptions({
      env: { 'BAD-NAME': 'x', GOOD: 'y' },
      wrappers: []
    })
    expect(skippedEnv).toEqual(['BAD-NAME'])
    expect(line).toBe('GOOD=y %command%')
  })
})

describe('aureliaPrefixArgs', () => {
  it('clears the prefix when empty', () => {
    expect(aureliaPrefixArgs(undefined, '/home/u')).toEqual(['--no-prefix'])
    expect(aureliaPrefixArgs('  ', '/home/u')).toEqual(['--no-prefix'])
  })

  it('expands a leading tilde only', () => {
    expect(aureliaPrefixArgs(' ~/Games/Elden ', '/home/u')).toEqual([
      '--prefix',
      '/home/u/Games/Elden'
    ])
    expect(aureliaPrefixArgs('~', '/home/u')).toEqual(['--prefix', '/home/u'])
    expect(aureliaPrefixArgs('/g/~x', '/home/u')).toEqual(['--prefix', '/g/~x'])
    expect(aureliaPrefixArgs('~bob/x', '/home/u')).toEqual([
      '--prefix',
      '~bob/x'
    ])
  })
})

describe('steamToolPrefix', () => {
  const proton = {
    bin: '/p/proton',
    name: 'GE-Proton10',
    type: 'proton' as const
  }
  const wine = { bin: '/usr/bin/wine', name: 'Wine', type: 'wine' as const }
  const install = '/lib/steamapps/common/Game'

  it('uses the compatdata folder for Proton', () => {
    expect(
      steamToolPrefix({ wineVersion: proton }, install, '10', '/home/u')
    ).toBe('/lib/steamapps/compatdata/10')
  })

  it('points plain Wine at pfx', () => {
    expect(
      steamToolPrefix({ wineVersion: wine }, install, '10', '/home/u')
    ).toBe('/lib/steamapps/compatdata/10/pfx')
  })

  it('prefers the custom prefix', () => {
    expect(
      steamToolPrefix(
        { wineVersion: proton, steamPrefix: '~/pfx/game' },
        install,
        '10',
        '/home/u'
      )
    ).toBe('/home/u/pfx/game')
  })

  it('gives up without a Steam library path', () => {
    expect(
      steamToolPrefix({ wineVersion: proton }, '/games/Game', '10', '/home/u')
    ).toBeUndefined()
  })
})

function wine(
  name: string,
  type: WineInstallation['type'],
  bin = `/wines/${name}/bin/wine`
): WineInstallation {
  return { name, type, bin }
}

describe('Steam runtime runner', () => {
  it('prefers a DXMT Wine over other builds', () => {
    const candidate = selectSteamRuntimeRunner([
      wine('Wine - 11.1', 'wine'),
      wine('Wine - 11.5-DXMT', 'wine'),
      wine('CrossOver - 26.3', 'crossover')
    ])
    expect(candidate?.name).toBe('Wine - 11.5-DXMT')
  })

  it('falls back to CrossOver when there is no DXMT build', () => {
    const candidate = selectSteamRuntimeRunner([
      wine('Wine - 11.5', 'wine'),
      wine('CrossOver - 26.3', 'crossover')
    ])
    expect(candidate?.name).toBe('CrossOver - 26.3')
  })

  it('never selects GPTK', () => {
    const candidate = selectSteamRuntimeRunner([
      wine('Game-Porting-Toolkit - 4.0', 'toolkit'),
      wine('Wine - 11.5', 'wine')
    ])
    expect(candidate?.name).toBe('Wine - 11.5')
    expect(
      selectSteamRuntimeRunner([wine('Game-Porting-Toolkit - 4.0', 'toolkit')])
    ).toBeUndefined()
  })

  it('recognises a GPTK runner path', () => {
    expect(
      isGptkRunner('/heroic/tools/game-porting-toolkit/GPTK-4.0/bin/wine')
    ).toBe(true)
    expect(isGptkRunner('/heroic/tools/wine/Wine-11.5-DXMT/bin/wine')).toBe(
      false
    )
  })
})

describe('syncDirectionFromArg', () => {
  it('maps Heroic sync commands to the right direction', () => {
    expect(syncDirectionFromArg('--skip-upload')).toBe('down')
    expect(syncDirectionFromArg('--force-download')).toBe('down')
    expect(syncDirectionFromArg('--skip-download')).toBe('up')
    expect(syncDirectionFromArg('--force-upload')).toBe('up')
  })

  it('keeps plain directions and both-ways syncs', () => {
    expect(syncDirectionFromArg('download')).toBe('down')
    expect(syncDirectionFromArg('upload')).toBe('up')
    expect(syncDirectionFromArg('')).toBeUndefined()
  })
})

describe('isSafeImageUrl', () => {
  it('accepts https URLs only', () => {
    expect(isSafeImageUrl('https://cdn.example.com/a.jpg')).toBe(true)
    expect(isSafeImageUrl('http://cdn.example.com/a.jpg')).toBe(false)
    expect(isSafeImageUrl('file:///etc/passwd')).toBe(false)
    expect(isSafeImageUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeImageUrl('not a url')).toBe(false)
    expect(isSafeImageUrl(undefined)).toBe(false)
    expect(isSafeImageUrl(42)).toBe(false)
  })
})

describe('buildScreenshots', () => {
  it('drops unsafe and duplicated entries and keeps safe thumbnails', () => {
    expect(
      buildScreenshots([
        { full: 'https://a/1.jpg', thumbnail: 'https://a/1-small.jpg' },
        { full: 'https://a/1.jpg' },
        { full: 'file:///secret.jpg' },
        { full: 'https://a/2.jpg', thumbnail: 'javascript:alert(1)' }
      ])
    ).toEqual([
      { full: 'https://a/1.jpg', thumbnail: 'https://a/1-small.jpg' },
      { full: 'https://a/2.jpg' }
    ])
  })

  it(`keeps at most ${MAX_SCREENSHOTS} screenshots`, () => {
    const candidates = Array.from({ length: 30 }, (_, index) => ({
      full: `https://a/${index}.jpg`
    }))
    expect(buildScreenshots(candidates)).toHaveLength(MAX_SCREENSHOTS)
  })
})

describe('getGogScreenshots', () => {
  it('fills the formatter template with full and thumbnail sizes', () => {
    const gamesData = {
      _embedded: {
        screenshots: [
          {
            _links: {
              self: {
                href: 'https://images.gog-statics.com/abc_{formatter}.jpg'
              }
            }
          },
          { _links: { self: { href: 'https://images.gog-statics.com/x.jpg' } } }
        ]
      }
    }

    expect(getGogScreenshots(gamesData)).toEqual([
      {
        full: 'https://images.gog-statics.com/abc_1600.jpg',
        thumbnail:
          'https://images.gog-statics.com/abc_product_card_screenshot_748.jpg'
      }
    ])
  })

  it('returns an empty list for missing or malformed data', () => {
    expect(getGogScreenshots(null)).toEqual([])
    expect(getGogScreenshots({ _embedded: { screenshots: 'oops' } })).toEqual(
      []
    )
  })
})

describe('getEpicScreenshots', () => {
  it('prefers still images over trailer thumbnails', () => {
    const carousel = {
      items: [
        { image: {}, video: { recipes: '{}' } },
        {
          image: { src: 'https://cdn2.unrealengine.com/trailer.jpg' },
          video: { recipes: '{}' }
        },
        { image: { src: 'https://cdn2.unrealengine.com/still.jpg' } }
      ]
    }

    expect(getEpicScreenshots(carousel)).toEqual([
      { full: 'https://cdn2.unrealengine.com/still.jpg' }
    ])
  })

  it('falls back to trailer thumbnails when there are no stills', () => {
    const carousel = {
      items: [
        {
          image: { src: 'https://cdn2.unrealengine.com/trailer.jpg' },
          video: { recipes: '{}' }
        }
      ]
    }

    expect(getEpicScreenshots(carousel)).toEqual([
      { full: 'https://cdn2.unrealengine.com/trailer.jpg' }
    ])
  })

  it('returns an empty list without a carousel', () => {
    expect(getEpicScreenshots(undefined)).toEqual([])
  })
})

describe('getSteamScreenshots', () => {
  it('maps full and thumbnail paths', () => {
    expect(
      getSteamScreenshots([
        {
          id: 0,
          path_thumbnail: 'https://shared.steamstatic.com/ss.600x338.jpg',
          path_full: 'https://shared.steamstatic.com/ss.1920x1080.jpg'
        }
      ])
    ).toEqual([
      {
        full: 'https://shared.steamstatic.com/ss.1920x1080.jpg',
        thumbnail: 'https://shared.steamstatic.com/ss.600x338.jpg'
      }
    ])
  })
})

describe('getUrlScreenshots', () => {
  it('maps plain URL lists', () => {
    expect(
      getUrlScreenshots(['https://m.media-amazon.com/a.jpg', 'bad'])
    ).toEqual([{ full: 'https://m.media-amazon.com/a.jpg' }])
  })

  it('returns an empty list for non arrays', () => {
    expect(getUrlScreenshots(undefined)).toEqual([])
  })
})

describe('runner capabilities', () => {
  it('offers no update, repair or cloud saves for zoom', () => {
    expect(runnerCapabilities.zoom).toEqual({
      update: false,
      repair: false,
      cloudSaves: false
    })
  })

  it('keeps update and repair for the stores that implement them', () => {
    for (const runner of ['legendary', 'gog', 'nile', 'steam', 'itchio']) {
      expect(supportsCapability(runner as Runner, 'update')).toBe(true)
      expect(supportsCapability(runner as Runner, 'repair')).toBe(true)
    }
  })

  it('reserves cloudSaves for real support, not syncSaves stubs', () => {
    expect(runnerCapabilities.nile.cloudSaves).toBe(false)
    expect(runnerCapabilities.itchio.cloudSaves).toBe(false)
    expect(runnerCapabilities.legendary.cloudSaves).toBe(true)
  })

  it('does not report capabilities for sideloaded games', () => {
    expect(supportsCapability('sideload', 'update')).toBe(false)
    expect(supportsCapability('sideload', 'cloudSaves')).toBe(false)
  })

  it('falls back to false for unknown runners', () => {
    expect(supportsCapability('unknown' as Runner, 'update')).toBe(false)
  })
})

const { translation: catalog } = JSON.parse(
  readFileSync(join(process.cwd(), 'public/locales/en.json'), 'utf-8')
) as { translation: Record<string, unknown> }

interface CatalogNode {
  [key: string]: string | CatalogNode
}

describe('zoom catalog', () => {
  it('has the zoom keys at the top level, not under header', () => {
    expect(catalog.zoom).toBeDefined()
    expect((catalog.header as CatalogNode).zoom).toBeUndefined()
  })

  it('keeps stores and uncategorized at the top level too', () => {
    const header = catalog.header as CatalogNode

    expect(header.zoom).toBeUndefined()
    expect(header.stores).toBeUndefined()
    expect(header.uncategorized).toBeUndefined()
    expect(catalog.stores).toBe('Stores')
    expect(catalog.uncategorized).toBe('Uncategorized')
  })

  it('resolves the collection copy and its plural summary', () => {
    const zoom = catalog.zoom as CatalogNode
    const collections = zoom.collections as CatalogNode

    expect(collections.title).toBe('Select files to install')
    expect(collections.description).toBe(
      'This product includes more than one file. Pick what you want to install.'
    )
    expect(collections.noFiles).toBe('This product has no files to install.')
    expect(collections.noBuildHint).toBe(
      'Choose another platform to see its files.'
    )
    expect(collections.changePlatform).toBe('Change platform')
    expect(collections.selectedTotal).toBe('Selected: {{size}}')
    expect(collections.extrasSummary_one).toBe('{{count}} files · {{size}}')
    expect(collections.extrasSummary_other).toBe('{{count}} files · {{size}}')
  })
})

const file = (id: string, extra = false): ZoomDownloadFile => ({
  id,
  name: extra ? `extra-${id}` : `game-${id}`,
  filename: extra ? `extra-${id}.zip` : `game-${id}.tar.xz`,
  size: '1 GB',
  total_size: 1024
})

const oneBuild = { game: [file('a')], extras: [] }
const buildWithExtras = { game: [file('a')], extras: [file('x', true)] }
const twoBuilds = { game: [file('a'), file('b')], extras: [file('x', true)] }

describe('zoom file selection', () => {
  it('skips the step only for a single game file without extras', () => {
    expect(shouldShowZoomCollections(oneBuild)).toBe(false)
    expect(shouldShowZoomCollections(buildWithExtras)).toBe(true)
    expect(shouldShowZoomCollections(twoBuilds)).toBe(true)
    // No files still shows the step so it can explain the empty product
    expect(shouldShowZoomCollections({ game: [], extras: [] })).toBe(true)
  })

  it('only offers files the platform install loop can apply', () => {
    expect(isInstallableZoomFile('setup.exe', 'windows')).toBe(true)
    expect(isInstallableZoomFile('manual.pdf', 'windows')).toBe(false)

    expect(isInstallableZoomFile('game.tar.xz', 'linux')).toBe(true)
    expect(isInstallableZoomFile('install.sh', 'linux')).toBe(true)
    expect(isInstallableZoomFile('installer.run', 'linux')).toBe(true)
    expect(isInstallableZoomFile('setup.exe', 'linux')).toBe(false)
    expect(isInstallableZoomFile('soundtrack.zip', 'linux')).toBe(false)
  })

  it('preselects every game file and leaves extras unchecked by default', () => {
    expect(zoomSelectionDefaults(twoBuilds)).toEqual(['a', 'b'])
    expect(
      zoomSelectionDefaults({ game: [], extras: twoBuilds.extras })
    ).toEqual([])
  })

  it('keeps stored ids, dropping files that disappeared', () => {
    expect(zoomSelectionDefaults(twoBuilds, ['a', 'gone'])).toEqual(['a'])
    expect(zoomSelectionDefaults(buildWithExtras, ['a', 'x'])).toEqual([
      'a',
      'x'
    ])
  })

  it('falls back to defaults when no stored game file exists', () => {
    expect(zoomSelectionDefaults(twoBuilds, ['x', 'gone'])).toEqual(['a', 'b'])
    expect(zoomSelectionDefaults(oneBuild, [])).toEqual(['a'])
  })

  it('counts only selected files and knows whether a game file is in', () => {
    expect(zoomFilesBytes([file('a'), file('x', true)])).toBe(2048)
    expect(hasSelectedGameFile(twoBuilds, ['x'])).toBe(false)
    expect(hasSelectedGameFile(twoBuilds, ['b'])).toBe(true)
    expect(selectedZoomFileGroups(twoBuilds, ['a']).extras).toEqual([])
  })

  it('keeps only ids that exist when the platform changes', () => {
    expect(carryZoomSelection(twoBuilds, ['a', 'x'])).toEqual(['a', 'x'])
    expect(carryZoomSelection(twoBuilds, ['a', 'gone'])).toEqual(['a'])
  })

  it('falls back to the new platform defaults when no game id survives', () => {
    const otherPlatform = {
      game: [file('b'), file('c')],
      extras: [file('x', true)]
    }

    expect(carryZoomSelection(otherPlatform, ['a', 'x'])).toEqual(['b', 'c'])
    expect(carryZoomSelection(otherPlatform, [])).toEqual(['b', 'c'])
  })

  it('rejects an install without a game file', () => {
    const result = resolveZoomInstallSelection(buildWithExtras, ['x'], 'pick')
    expect(result).toEqual({ error: 'pick' })
  })

  it('defaults to all game files when no selection is sent', () => {
    const result = resolveZoomInstallSelection(twoBuilds, undefined, 'pick')

    expect('selection' in result && result.selection.game).toHaveLength(2)
    expect('selection' in result && result.ids).toEqual(['a', 'b'])
  })

  it('keeps the selected game files and extras', () => {
    const result = resolveZoomInstallSelection(twoBuilds, ['b', 'x'], 'pick')

    expect('ids' in result && result.ids).toEqual(['b', 'x'])
    expect('selection' in result && result.selection.game).toEqual([file('b')])
  })
})

describe('zoom installer errors', () => {
  it('reports the HTTP status when the API answered', () => {
    expect(installerLookupError(404)).toBe(
      'Zoom installer lookup failed (HTTP 404)'
    )
  })

  it('does not invent a status when the request never got one', () => {
    expect(installerLookupError()).toBe(
      'Zoom installer lookup failed (network or auth error)'
    )
  })

  it('names the platform when no installer is listed', () => {
    expect(missingInstallersError('linux')).toBe(
      'No installers available for linux on this product'
    )
  })
})

describe('zoom linux install paths', () => {
  it('reads the installer from the download root', () => {
    expect(linuxInstallerPath('/games/.zoom-download', 'game.tar.xz')).toBe(
      '/games/.zoom-download/game.tar.xz'
    )
  })

  it('finds start.sh in the extracted game folder', () => {
    const root = mkdtempSync(join(tmpdir(), 'zoom-install-'))
    const gamePath = join(root, 'game')
    mkdirSync(gamePath)
    writeFileSync(join(gamePath, 'start.sh'), '')

    expect(resolveStartScript(gamePath)).toBe(join(gamePath, 'start.sh'))

    rmSync(root, { recursive: true, force: true })
  })

  it('finds start.sh inside a single extracted folder', () => {
    const root = mkdtempSync(join(tmpdir(), 'zoom-install-'))
    const gamePath = join(root, 'Game')
    mkdirSync(gamePath)
    writeFileSync(join(gamePath, 'start.sh'), '')

    expect(findStartScript(root)).toBe(join(gamePath, 'start.sh'))

    rmSync(root, { recursive: true, force: true })
  })

  it('ignores the extras folder when looking for the game', () => {
    const root = mkdtempSync(join(tmpdir(), 'zoom-install-'))
    mkdirSync(join(root, 'extras'))
    writeFileSync(join(root, 'start.sh'), '')

    expect(findStartScript(root)).toBe(join(root, 'start.sh'))

    rmSync(root, { recursive: true, force: true })
  })

  it('does not guess between several top-level folders', () => {
    const root = mkdtempSync(join(tmpdir(), 'zoom-install-'))
    mkdirSync(join(root, 'one'))
    mkdirSync(join(root, 'two'))

    expect(findStartScript(root)).toBeUndefined()

    rmSync(root, { recursive: true, force: true })
  })

  it('returns undefined when start.sh is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'zoom-install-'))

    expect(resolveStartScript(root)).toBeUndefined()

    rmSync(root, { recursive: true, force: true })
  })
})

const installed = [
  { appName: 'zoom-1', install_path: '/games/one' },
  { appName: 'zoom-2', install_path: '/games/two' }
]

describe('withInstallPath', () => {
  it('rewrites only the moved game', () => {
    const updated = withInstallPath(installed, 'zoom-2', '/new/two')

    expect(updated).toEqual([
      { appName: 'zoom-1', install_path: '/games/one' },
      { appName: 'zoom-2', install_path: '/new/two' }
    ])
  })

  it('does not mutate the stored list', () => {
    withInstallPath(installed, 'zoom-1', '/new/one')

    expect(installed[0].install_path).toBe('/games/one')
  })

  it('returns undefined for an unknown game', () => {
    expect(withInstallPath(installed, 'zoom-3', '/new/three')).toBeUndefined()
  })
})

describe('remapInstallPath', () => {
  it('re-points a path inside the old install folder', () => {
    expect(
      remapInstallPath('/old/game/start.sh', '/old/game', '/new/game')
    ).toBe('/new/game/start.sh')
  })

  it('leaves values outside the old folder untouched', () => {
    expect(remapInstallPath('/other/start.sh', '/old/game', '/new/game')).toBe(
      '/other/start.sh'
    )
  })

  it('handles a missing value', () => {
    expect(remapInstallPath(undefined, '/old', '/new')).toBeUndefined()
  })

  it('does not claim a sibling folder with a shared prefix', () => {
    expect(
      remapInstallPath('/games/Game2/start.sh', '/games/Game', '/new/Game')
    ).toBe('/games/Game2/start.sh')
  })

  it('remaps the folder itself', () => {
    expect(remapInstallPath('/games/Game', '/games/Game', '/new/Game')).toBe(
      '/new/Game'
    )
  })
})

describe('extractZoomScreenshots', () => {
  it('reads a screenshots array of plain urls', () => {
    const payload = {
      id: 'abc',
      title: 'Dead Synchronicity',
      screenshots: [
        'https://cdn.zoom-platform.com/games/1/shot-1.jpg',
        'https://cdn.zoom-platform.com/games/1/shot-2.png'
      ]
    }

    expect(extractZoomScreenshots(payload)).toEqual([
      { full: 'https://cdn.zoom-platform.com/games/1/shot-1.jpg' },
      { full: 'https://cdn.zoom-platform.com/games/1/shot-2.png' }
    ])
  })

  it('reads a gallery of objects and is case insensitive', () => {
    const payload = {
      Gallery: [
        { url: 'https://cdn.zoom-platform.com/a.webp' },
        { src: 'https://cdn.zoom-platform.com/b.jpeg' }
      ]
    }

    expect(extractZoomScreenshots(payload).map((shot) => shot.full)).toEqual([
      'https://cdn.zoom-platform.com/a.webp',
      'https://cdn.zoom-platform.com/b.jpeg'
    ])
  })

  it('never returns the poster, cover or logo', () => {
    const payload = {
      poster_url: 'https://cdn.zoom-platform.com/poster.jpg',
      cover: { url: 'https://cdn.zoom-platform.com/cover.jpg' },
      logo: 'https://cdn.zoom-platform.com/logo.png'
    }

    expect(extractZoomScreenshots(payload)).toEqual([])
  })

  it('ignores non https and non image urls', () => {
    const payload = {
      screenshots: [
        'http://cdn.zoom-platform.com/insecure.jpg',
        'https://cdn.zoom-platform.com/page.html',
        'https://cdn.zoom-platform.com/ok.png'
      ]
    }

    expect(extractZoomScreenshots(payload)).toEqual([
      { full: 'https://cdn.zoom-platform.com/ok.png' }
    ])
  })

  it('survives unexpected payloads', () => {
    expect(extractZoomScreenshots(null)).toEqual([])
    expect(extractZoomScreenshots('nope')).toEqual([])
  })
})
