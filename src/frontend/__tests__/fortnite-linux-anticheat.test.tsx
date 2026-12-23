/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import i18next from 'i18next'

import Anticheat, {
  getFortniteLinuxConfirmOptions
} from 'frontend/components/UI/Anticheat'
import { anticheatConfirmationFor } from 'frontend/helpers/games'
import { AntiCheatInfo } from 'common/types'
import ContextProvider from 'frontend/state/ContextProvider'
import type { ContextType } from 'frontend/types'

jest.mock('frontend/helpers', () => ({ createNewWindow: jest.fn() }))

const denied: AntiCheatInfo = {
  status: 'Denied',
  anticheats: ['Easy Anti-Cheat'],
  notes: [],
  native: false,
  storeIds: { epic: { namespace: 'fn', slug: 'fortnite' } },
  reference: 'https://areweanticheatyet.com/?search=fortnite',
  updates: []
}

const renderAnticheat = (
  anticheatInfo: AntiCheatInfo | null,
  appName = 'Some Game',
  platform: NodeJS.Platform = 'linux'
) =>
  render(
    <ContextProvider.Provider value={{ platform } as ContextType}>
      <Anticheat
        anticheatInfo={anticheatInfo}
        appName={appName}
        runner="legendary"
      />
    </ContextProvider.Provider>
  )

describe('Fortnite on Linux notice', () => {
  it.each([
    ['Denied', denied],
    ['no anticheat data', null]
  ])('shows the notice with %s and no AWACY detail', (_label, info) => {
    renderAnticheat(info, 'Fortnite')

    expect(screen.getByText('Fortnite on Linux (beta)')).toBeTruthy()
    expect(screen.queryByText('Denied')).toBeNull()
    expect(screen.queryByText('Source')).toBeNull()
    expect(screen.queryByText('Reference')).toBeNull()
    expect(screen.queryByText(/Multiplayer features may not work/)).toBeNull()
  })

  it('keeps the generic notice for other games and Fortnite on Windows', () => {
    const otherGame = renderAnticheat(denied)
    expect(
      screen.getByText('This game includes anticheat software')
    ).toBeTruthy()
    otherGame.unmount()

    renderAnticheat(denied, 'Fortnite', 'win32')
    expect(
      screen.getByText('This game includes anticheat software')
    ).toBeTruthy()
  })
})

describe('Fortnite on Linux confirmation', () => {
  it('shows the canonical copy and continues the install', () => {
    const handleInstall = jest.fn()
    const options = getFortniteLinuxConfirmOptions(
      i18next.getFixedT('en', 'translation'),
      handleInstall,
      '/games/fortnite'
    )

    render(options.message)

    expect(options.title).toBe('Fortnite on Linux (beta)')
    expect(
      screen.getByText(/Fortnite runs in Zero through Proton/)
    ).toBeTruthy()
    expect(
      screen.getByText(
        'Steam Deck and SteamOS are not supported for Fortnite yet.'
      )
    ).toBeTruthy()
    expect(screen.getByText(/AreWeAntiCheatYet may still list/)).toBeTruthy()
    expect(options.buttons.map((button) => button.text)).toEqual([
      'Continue installation',
      'Cancel'
    ])

    options.buttons[0].onClick()
    expect(handleInstall).toHaveBeenCalledWith('/games/fortnite', true)
  })
})

describe('anticheat confirmation gating', () => {
  it('uses the Fortnite flow only for Fortnite on Linux', () => {
    const fortnite = { appName: 'Fortnite', runner: 'legendary' as const }

    expect(anticheatConfirmationFor(denied, 'linux', fortnite)).toBe('fortnite')
    expect(anticheatConfirmationFor(null, 'linux', fortnite)).toBe('fortnite')
    expect(anticheatConfirmationFor(denied, 'win32', fortnite)).toBe('generic')
    expect(
      anticheatConfirmationFor(denied, 'linux', {
        appName: 'Apex Legends',
        runner: 'legendary'
      })
    ).toBe('generic')
  })
})
