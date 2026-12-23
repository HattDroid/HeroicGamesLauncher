import { logDebug, logError, logWarning } from 'backend/logger'
import { axiosClient } from 'backend/utils'
import { fetchPCGamingWikiInfo } from '../pcgamingwiki'

jest.mock('backend/logger')

const wikitext = `{{Infobox game/row/reception|Metacritic|the-witcher-3-wild-hunt|10}}
{{Infobox game/row/reception|OpenCritic|463/the-witcher-3-wild-hunt|22}}
{{Infobox game/row/reception|IGDB|the-witcher-3-wild-hunt|40}}
|steam appid  = 100
|direct3d versions      = 11, 12
|hltb         = 10101
`
const info = {
  steamID: '100',
  metacritic: { score: '10', urlid: 'the-witcher-3-wild-hunt' },
  genres: [''],
  opencritic: { score: '22', urlid: '463/the-witcher-3-wild-hunt' },
  releaseDate: [],
  igdb: { score: '40', urlid: 'the-witcher-3-wild-hunt' },
  howLongToBeatID: '10101',
  direct3DVersions: ['11', '12'],
  cover: undefined
}

const found = (...search: { pageid?: number; title?: string }[]) => ({
  data: { query: { search } }
})
const page = { data: { parse: { wikitext: { '*': wikitext } } } }

const answer = (...responses: object[]) => {
  const get = jest.spyOn(axiosClient, 'get')
  for (const response of responses) get.mockResolvedValueOnce(response)
  return get
}

describe('fetchPCGamingWikiInfo', () => {
  test('reads the page found by title', async () => {
    answer(found({ pageid: 1 }), page)
    await expect(fetchPCGamingWikiInfo('The Witcher 3')).resolves.toStrictEqual(
      { status: 'found', info }
    )
  })

  test('resolves the GOG id through the redirect API', async () => {
    const location =
      'https://www.pcgamingwiki.com/wiki/The_Witcher_3:_Wild_Hunt'
    const get = answer({ status: 302, headers: { location } }, page)

    await expect(
      fetchPCGamingWikiInfo('The Witcher 3', '1234')
    ).resolves.toStrictEqual({ status: 'found', info })
    expect(get).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('api/gog.php?page=1234'),
      expect.objectContaining({ maxRedirects: 0 })
    )
    expect(get).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('page=The%20Witcher%203%3A%20Wild%20Hunt'),
      expect.anything()
    )
  })

  test('searches the title when the GOG redirect does not resolve', async () => {
    const get = answer(
      { status: 200, headers: {} },
      found({ pageid: 1, title: 'Hades' }),
      page
    )

    await expect(fetchPCGamingWikiInfo('Hades', '1234')).resolves.toMatchObject(
      { status: 'found' }
    )
    expect(get).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('pageid=1'),
      expect.anything()
    )
  })

  test('prefers the exact title over the first result', async () => {
    const get = answer(
      found({ pageid: 2, title: 'Hades II' }, { pageid: 1, title: 'Hades' }),
      page
    )

    await fetchPCGamingWikiInfo('Hades')
    expect(get).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('pageid=1'),
      expect.anything()
    )
  })

  test.each([[[]], [[{ pageid: undefined }]]])(
    'reports notFound for the results %j',
    async (search) => {
      answer(found(...search))
      await expect(fetchPCGamingWikiInfo('Unknown')).resolves.toStrictEqual({
        status: 'notFound'
      })
    }
  )

  test.each([{ invalid: '' }, { wikitext: undefined }])(
    'has no info for a page with %p',
    async (parse) => {
      answer(found({ pageid: 1 }), { data: { parse } })
      await expect(fetchPCGamingWikiInfo('Unknown')).resolves.toStrictEqual({
        status: 'notFound'
      })
    }
  )

  test('reports failed when the request throws', async () => {
    const error = new Error('Failed')
    jest.spyOn(axiosClient, 'get').mockRejectedValueOnce(error)

    await expect(fetchPCGamingWikiInfo('Minit')).resolves.toStrictEqual({
      status: 'failed'
    })
    expect(logError).toBeCalledWith(
      ['Was not able to get PCGamingWiki data for Minit: Failed', error],
      'ExtraGameInfo'
    )
  })

  test('warns about a blocked wiki only once', async () => {
    jest.spyOn(axiosClient, 'get').mockRejectedValue({
      isAxiosError: true,
      response: { status: 403 },
      config: { url: 'https://www.pcgamingwiki.com/w/api.php' }
    })

    await fetchPCGamingWikiInfo('Hades')
    expect(logWarning).toHaveBeenCalledWith(
      'PCGamingWiki is refusing requests (HTTP 403); its wiki data and scores will be skipped',
      'ExtraGameInfo'
    )
    expect(logError).not.toHaveBeenCalled()

    await fetchPCGamingWikiInfo('Hades II')
    expect(logWarning).toHaveBeenCalledTimes(1)
    expect(logDebug).toHaveBeenCalledWith(
      'PCGamingWiki still refusing Hades II (HTTP 403)',
      'ExtraGameInfo'
    )
  })
})
