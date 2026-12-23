/**
 * @jest-environment jsdom
 */
import i18next from 'i18next'
import { getStatusLabel } from '../constants'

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
