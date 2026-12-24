const mockFetch = jest.fn<Promise<unknown>, [string]>()
const mockConfig: Record<string, unknown> = {}

jest.mock('backend/logger', () => ({
  LogPrefix: { HumbleBundle: 'HumbleBundle' },
  logWarning: jest.fn()
}))
jest.mock('backend/utils', () => ({}))
jest.mock('../api', () => ({
  humbleSession: () => ({
    fetch: (url: string) => mockFetch(url),
    cookies: { get: async () => [] }
  })
}))
jest.mock('../electronStores', () => ({
  configStore: {
    get_nodefault: (key: string) => mockConfig[key],
    set: (key: string, value: unknown) => {
      mockConfig[key] = value
    },
    delete: (key: string) => {
      delete mockConfig[key]
    }
  }
}))

import { HumbleBundleUser } from '../user'

const userData = { email: 'player@example.com' }
const answer = (status: number, body: unknown = {}) => ({
  status,
  ok: status === 200,
  json: async () => body
})

describe('the Humble account at start', () => {
  beforeEach(() => {
    Object.assign(mockConfig, { userData, isLoggedIn: true })
  })

  it.each([
    ['offline', async () => Promise.reject(new Error('offline'))],
    ['when Humble has a problem', async () => answer(503)]
  ])('stays signed in %s', async (_name, respond) => {
    mockFetch.mockImplementation(respond)

    expect(await HumbleBundleUser.getUserInfo()).toEqual(userData)
    expect(mockConfig).toMatchObject({ userData, isLoggedIn: true })
  })

  it('is signed out when the session ended', async () => {
    mockFetch.mockResolvedValue(answer(401))

    expect(await HumbleBundleUser.getUserInfo()).toBeUndefined()
    expect(mockConfig).toEqual({ isLoggedIn: false })
  })

  it('follows the session', async () => {
    const traits = { email: 'other@example.com' }
    mockFetch.mockResolvedValue(answer(200, { identity: { traits } }))

    expect(await HumbleBundleUser.getUserInfo()).toEqual(traits)
    expect(mockConfig.userData).toEqual(traits)
  })
})
