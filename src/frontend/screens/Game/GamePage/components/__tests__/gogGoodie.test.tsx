/**
 * @jest-environment jsdom
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import { GameInfo, InstallProgress } from 'common/types'
import { GameContextType } from 'frontend/types'
import GameContext from '../../../GameContext'
import MainButton from '../MainButton'
import GameStatus from '../GameStatus'

jest.mock('frontend/helpers', () => ({
  getProgress: () => 0
}))

jest.mock('react-router-dom', () => ({
  Link: ({ children }: { children?: unknown }) => children
}))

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

const progress: InstallProgress = { eta: '', percent: 0 }

const value: GameContextType = {
  appName: 'gog-game',
  runner: 'gog',
  gameInfo: {
    app_name: 'gog-game',
    runner: 'gog',
    is_installed: false
  } as GameInfo,
  gameExtraInfo: null,
  gameSettings: null,
  gameInstallInfo: null,
  is: { notInstallable: true } as GameContextType['is'],
  status: undefined,
  wikiInfo: null
}

describe('GOG goodie stays unchanged', () => {
  it('keeps the not installable button', () => {
    render(
      <GameContext.Provider value={value}>
        <MainButton
          gameInfo={value.gameInfo as GameInfo}
          handlePlay={jest.fn()}
          handleInstall={jest.fn()}
        />
      </GameContext.Provider>
    )

    expect(screen.getByRole('button', { name: 'Not installable' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('keeps the gog-goodie status copy', () => {
    render(
      <GameContext.Provider value={value}>
        <GameStatus gameInfo={value.gameInfo as GameInfo} progress={progress} />
      </GameContext.Provider>
    )

    expect(
      screen.getByText(/Check downloadable content on https:\/\/gog\.com/)
    ).toBeTruthy()
  })
})
