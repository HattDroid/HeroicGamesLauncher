import { logError } from 'backend/logger'
import { axiosClient } from 'backend/utils'
import { getInfoFromProtonDB, getSteamDeckComp } from '../steamRatings'

jest.mock('backend/logger')

describe.each([
  [
    'ProtonDB',
    getInfoFromProtonDB,
    { tier: 'gold' },
    { tierLevel: 'gold' },
    { level: 'gold' }
  ],
  [
    'Steam Deck',
    getSteamDeckComp,
    { results: { resolved_category: 1 } },
    { results: { tierLevel: 'gold' } },
    { category: 1 }
  ]
])('%s', (name, getInfo, data, changedData, info) => {
  const get = () => jest.spyOn(axiosClient, 'get')

  test('reads the rating of a Steam game', async () => {
    get().mockResolvedValue({ data })
    await expect(getInfo('1234')).resolves.toStrictEqual(info)
  })

  test('has no rating after an API change', async () => {
    get().mockResolvedValue({ data: changedData })
    await expect(getInfo('1234')).resolves.toBeNull()
  })

  test('has no rating for an unknown game', async () => {
    get().mockRejectedValue(new Error('not found'))
    await expect(getInfo('1234')).resolves.toBeNull()
    expect(logError).toBeCalledWith(
      [`Was not able to get ${name} data for 1234`, undefined],
      'ExtraGameInfo'
    )
  })

  test('asks nothing without a Steam id', async () => {
    const request = get()
    await expect(getInfo('')).resolves.toBeNull()
    expect(request).not.toBeCalled()
  })
})
