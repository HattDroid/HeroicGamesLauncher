/**
 * @jest-environment jsdom
 */
import i18next from 'i18next'
import {
  getStatusLabel,
  handleNonAvailableGames,
  isKnownAsNonAvailable
} from '../constants'

const t = i18next.getFixedT('en', 'gamepage')

describe('getStatusLabel', () => {
  it('shows the download percent while installing', () => {
    expect(
      getStatusLabel({
        status: 'installing',
        t,
        runner: 'legendary',
        percent: 42
      })
    ).toBe('Downloading 42%')
  })

  it('shows paused instead of a percent while the install is paused', () => {
    expect(
      getStatusLabel({
        status: 'installing',
        t,
        runner: 'legendary',
        percent: 42,
        statusContext: 'paused'
      })
    ).toBe('Paused')

    expect(
      getStatusLabel({
        status: 'updating',
        t,
        runner: 'legendary',
        percent: 42,
        statusContext: 'paused'
      })
    ).toBe('Paused')
  })
})

const setProbe = (implementation: () => Promise<boolean>) => {
  ;(window as unknown as { api: { isGameAvailable: jest.Mock } }).api = {
    isGameAvailable: jest.fn(implementation)
  }
}

describe('handleNonAvailableGames', () => {
  it('treats a failed probe as available instead of throwing', async () => {
    setProbe(() => Promise.reject(new Error('reply was never sent')))

    await expect(handleNonAvailableGames('failed-probe', 'zoom')).resolves.toBe(
      true
    )
    expect(isKnownAsNonAvailable('failed-probe')).toBe(false)
  })

  it('stores games reported as unavailable', async () => {
    setProbe(() => Promise.resolve(false))

    await expect(
      handleNonAvailableGames('missing-game', 'legendary')
    ).resolves.toBe(false)
    expect(isKnownAsNonAvailable('missing-game')).toBe(true)
  })

  it('removes a game from the list once it is available again', async () => {
    setProbe(() => Promise.resolve(false))
    await handleNonAvailableGames('back-again', 'legendary')

    setProbe(() => Promise.resolve(true))
    await expect(
      handleNonAvailableGames('back-again', 'legendary')
    ).resolves.toBe(true)
    expect(isKnownAsNonAvailable('back-again')).toBe(false)
  })
})
