/**
 * @jest-environment jsdom
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import { GameInfo } from 'common/types'
import GameBadges from '../GameBadges'

const mockReact = React

jest.mock('frontend/components/UI', () => ({
  Badge: ({ children }: { children?: React.ReactNode }) =>
    mockReact.createElement('span', null, children)
}))

const makeGame = (overrides: Partial<GameInfo> = {}): GameInfo =>
  ({
    app_name: 'game',
    runner: 'itchio',
    title: 'Game',
    art_cover: '',
    art_square: '',
    install: {},
    is_installed: false,
    canRunOffline: true,
    ...overrides
  }) as GameInfo

const renderBadges = (gameInfo: GameInfo) =>
  render(
    <GameBadges
      gameInfo={gameInfo}
      genres={[]}
      runner={gameInfo.runner}
      extraInfo={null}
    />
  )

describe('GameBadges platform badges', () => {
  it.each<[string, Partial<GameInfo>, string[]]>([
    [
      'every offered platform',
      { availablePlatforms: ['linux', 'Mac', 'Windows'] },
      ['Linux', 'macOS', 'Windows']
    ],
    ['only Linux', { availablePlatforms: ['linux'] }, ['Linux']],
    ['only Windows', { availablePlatforms: ['Windows'] }, ['Windows']],
    [
      'the installed platform instead of the offered ones',
      {
        install: { platform: 'Mac' },
        is_installed: true,
        availablePlatforms: ['linux', 'Windows']
      },
      ['macOS']
    ],
    ['Windows without a platform list', { runner: 'gog' }, ['Windows']]
  ])('shows %s', (_name, game, platforms) => {
    renderBadges(makeGame(game))
    expect(
      screen
        .queryAllByText(/^(Linux|macOS|Windows)$/)
        .map(({ textContent }) => textContent)
        .sort()
    ).toEqual(platforms.sort())
  })
})
