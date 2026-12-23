import axios from 'axios'
import { app } from 'electron'
import { getArtwork, searchGame } from '../steamgrid'

jest.mock('axios')
const mockedAxios = axios as jest.Mocked<typeof axios>

const apiKey = 'test-api-key'
const headers = {
  Authorization: `Bearer ${apiKey}`,
  'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ZeroGameLauncher/${app.getVersion()}`
}
const answer = (data: object) =>
  mockedAxios.get.mockResolvedValueOnce({ data: { success: true, ...data } })

describe('SteamGridDB', () => {
  it('finds games', async () => {
    const data = [{ id: 1, name: 'Game 1' }]
    answer({ data })

    await expect(searchGame(apiKey, 'query')).resolves.toEqual(data)
    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://www.steamgriddb.com/api/v2/search/autocomplete/query',
      { headers, timeout: 15_000 }
    )
  })

  it('lists the artwork of a game', async () => {
    const data = [{ id: 10, url: 'url1', thumb: 'thumb1' }]
    answer({ data })

    await expect(
      getArtwork('grids', apiKey, {
        gameId: 123,
        dimensions: ['460x215', '920x430'],
        styles: ['alternate', 'blurred']
      })
    ).resolves.toEqual(data)
    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://www.steamgriddb.com/api/v2/grids/game/123',
      {
        params: {
          dimensions: '460x215,920x430',
          styles: 'alternate,blurred'
        },
        headers,
        timeout: 15_000
      }
    )
  })

  it.each([
    [['Invalid API Key'], 'Invalid API Key'],
    [undefined, 'Failed to get search/autocomplete/query']
  ])('reports a refusal with the errors %p', async (errors, message) => {
    answer({ success: false, errors })
    await expect(searchGame(apiKey, 'query')).rejects.toThrow(message)
  })
})
