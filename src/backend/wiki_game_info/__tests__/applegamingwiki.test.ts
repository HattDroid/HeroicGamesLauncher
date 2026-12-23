import { logError, logWarning } from 'backend/logger'
import { axiosClient } from 'backend/utils'
import { getInfoFromAppleGamingWiki } from '../applegamingwiki'

jest.mock('backend/logger')
jest.mock('electron-store')

const mockPage = (pageid?: number, parse?: object) =>
  jest
    .spyOn(axiosClient, 'get')
    .mockResolvedValueOnce({ data: { query: { search: [{ pageid }] } } })
    .mockResolvedValueOnce({ data: { parse } })

describe('getInfoFromAppleGamingWiki', () => {
  test('reads the ratings and the CrossOver link', async () => {
    mockPage(1, {
      wikitext: {
        '*':
          '|pcgamingwiki = The_Witcher_3:_Wild_Hunt\n' +
          '|codeweavers  = the-witcher-3-wild-hunt\n' +
          '|crossover            = Playable\n' +
          '|wine                 = Playable\n'
      }
    })

    await expect(
      getInfoFromAppleGamingWiki('The Witcher 3')
    ).resolves.toStrictEqual({
      crossoverRating: 'Playable',
      wineRating: 'Playable',
      crossoverLink: 'the-witcher-3-wild-hunt'
    })
  })

  test('finds nothing without a page', async () => {
    mockPage()
    await expect(getInfoFromAppleGamingWiki('Hades')).resolves.toBeNull()
  })

  test.each([{ invalid: '' }, { wikitext: undefined }])(
    'has empty ratings for a page with %p',
    async (parse) => {
      mockPage(1, parse)
      await expect(
        getInfoFromAppleGamingWiki('The Witcher 3')
      ).resolves.toStrictEqual({
        crossoverLink: '',
        wineRating: '',
        crossoverRating: ''
      })
    }
  )

  test('catches a failed request', async () => {
    const error = new Error('Failed')
    jest.spyOn(axiosClient, 'get').mockRejectedValueOnce(error)

    await expect(getInfoFromAppleGamingWiki('Hades')).resolves.toBeNull()
    expect(logError).toBeCalledWith(
      ['Was not able to get AppleGamingWiki data for Hades: Failed', error],
      'ExtraGameInfo'
    )
  })

  test('warns instead of dumping a stack when the wiki blocks us', async () => {
    jest.spyOn(axiosClient, 'get').mockRejectedValue({
      isAxiosError: true,
      response: { status: 403 },
      config: { url: 'https://www.applegamingwiki.com/w/api.php' }
    })

    await expect(getInfoFromAppleGamingWiki('Hades')).resolves.toBeNull()
    expect(logWarning).toHaveBeenCalledWith(
      'AppleGamingWiki is refusing requests (HTTP 403); its compatibility data will be skipped',
      'ExtraGameInfo'
    )
    expect(logError).not.toHaveBeenCalled()
  })
})
