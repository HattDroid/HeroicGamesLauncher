/**
 * @jest-environment jsdom
 */
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { AppSettings, GameInfo } from 'common/types'
import { GameContextType, SettingsContextType } from 'frontend/types'
import GameContext from '../../../GameContext'
import SettingsContext from 'frontend/screens/Settings/SettingsContext'
import MainButton from '../MainButton'

const mockReact = React

jest.mock('frontend/components/UI', () => ({
  Button: ({
    children,
    onClick
  }: Pick<React.ComponentProps<'button'>, 'children' | 'onClick'>) =>
    mockReact.createElement('button', { type: 'button', onClick }, children),
  Icon: () => null,
  ProgressBar: () => null
}))

const gameInfo = {
  app_name: 'some-game',
  runner: 'legendary',
  is_installed: true
} as GameInfo

const gameValue: GameContextType = {
  appName: 'some-game',
  runner: 'legendary',
  gameInfo,
  gameExtraInfo: null,
  gameSettings: null,
  gameInstallInfo: null,
  is: {} as GameContextType['is'],
  status: undefined,
  wikiInfo: null
}

function settingsValue(
  verboseLogs: boolean,
  setSetting: SettingsContextType['setSetting'] = jest.fn()
): SettingsContextType {
  return {
    getSetting: ((key: keyof AppSettings, fallback: unknown) =>
      key === 'verboseLogs'
        ? verboseLogs
        : fallback) as SettingsContextType['getSetting'],
    setSetting,
    config: {},
    isDefault: false,
    appName: 'some-game',
    runner: 'legendary',
    gameInfo,
    isMacNative: false,
    isLinuxNative: false
  }
}

function renderMainButton(
  verboseLogs: boolean,
  {
    handlePlay = jest.fn(() => Promise.resolve()),
    setSetting = jest.fn()
  }: {
    handlePlay?: jest.Mock
    setSetting?: jest.Mock
  } = {}
) {
  render(
    <GameContext.Provider value={gameValue}>
      <SettingsContext.Provider value={settingsValue(verboseLogs, setSetting)}>
        <MainButton
          gameInfo={gameInfo}
          handlePlay={handlePlay}
          handleInstall={jest.fn()}
        />
      </SettingsContext.Provider>
    </GameContext.Provider>
  )

  return { handlePlay, setSetting }
}

describe('MainButton verbose logs', () => {
  it('keeps the setting when pressing Play with verbose logs enabled and hides Play with logs', () => {
    const { handlePlay, setSetting } = renderMainButton(true)

    expect(screen.queryByRole('button', { name: 'Play with logs' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Play' }))

    expect(handlePlay).toHaveBeenCalledWith(gameInfo)
    expect(setSetting).not.toHaveBeenCalled()
  })

  it('shows Play with logs when verbose logs are disabled', () => {
    renderMainButton(false)

    expect(screen.getByRole('button', { name: 'Play with logs' })).toBeTruthy()
  })

  it('enables verbose logs when pressing Play with logs', () => {
    const { handlePlay, setSetting } = renderMainButton(false)

    fireEvent.click(screen.getByRole('button', { name: 'Play with logs' }))

    expect(setSetting).toHaveBeenCalledWith('verboseLogs', true)
    expect(handlePlay).toHaveBeenCalledWith(gameInfo)
  })
})
