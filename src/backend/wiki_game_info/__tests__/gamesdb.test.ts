import { axiosClient } from 'backend/utils'
import { logError } from 'backend/logger'
import { getInfoFromGamesDB } from '../gamesdb'

jest.mock('backend/logger')
jest.mock('electron-store')

const releases = [
  { platform_id: 'gog', external_id: '1458127099' },
  { platform_id: 'steam', external_id: '323580' }
]

describe('getInfoFromGamesDB', () => {
  test.each([
    ['legendary', '323580'],
    ['sideload', '']
  ] as const)('for a %s game the Steam id is "%s"', async (runner, steamID) => {
    jest
      .spyOn(axiosClient, 'get')
      .mockResolvedValue({ data: { game: { releases } } })

    await expect(
      getInfoFromGamesDB('Jotun', 'Grouse', runner)
    ).resolves.toStrictEqual({ steamID })
  })

  test('has no Steam id when the request fails', async () => {
    jest
      .spyOn(axiosClient, 'get')
      .mockRejectedValueOnce({ response: { data: 'Failed' } })

    await expect(
      getInfoFromGamesDB('Jotun', 'Grouse', 'legendary')
    ).resolves.toStrictEqual({ steamID: '' })
    expect(logError).toBeCalledWith(
      ['Was not able to get GamesDB data for Grouse', 'Failed'],
      'ExtraGameInfo'
    )
  })
})
