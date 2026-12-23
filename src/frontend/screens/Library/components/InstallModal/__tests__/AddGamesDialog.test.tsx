/**
 * @jest-environment jsdom
 */
import React, { useContext } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import type { GameInfo } from 'common/types'
import { addTargets, useAddGames } from 'frontend/state/AddGames'
import ContextProvider from 'frontend/state/ContextProvider'
import AddGamesDialog from '../AddGamesDialog'

const mockReact = React

function mockChildren({ children }: { children?: React.ReactNode }) {
  return mockReact.createElement('div', null, children)
}

jest.mock('frontend/components/UI', () => ({
  Button: ({ children, onClick, disabled }: React.ComponentProps<'button'>) =>
    mockReact.createElement('button', { onClick, disabled }, children)
}))

jest.mock('frontend/components/UI/Modal', () => ({
  Modal: mockChildren,
  ModalContent: mockChildren,
  ModalFooter: mockChildren,
  ModalHeader: mockChildren
}))

const added = {
  runner: 'sideload',
  install: { executable: 'C:\\old.exe' }
} as GameInfo

function Dialog() {
  const context = useContext(ContextProvider)
  return (
    <ContextProvider.Provider value={{ ...context, allGames: [added] }}>
      <AddGamesDialog />
    </ContextProvider.Provider>
  )
}

it('adds the chosen games, but none twice', async () => {
  const addNewApp = jest.fn()
  Object.defineProperty(window, 'api', {
    configurable: true,
    value: {
      addNewApp,
      findCover: async () => Promise.resolve('https://cover'),
      getStoreApps: async () => Promise.resolve([])
    }
  })
  addTargets([
    { target: 'C:\\old.exe', title: 'Old' },
    { target: 'uplay://launch/1/0', title: 'New' },
    { target: 'uplay://launch/1/0', title: 'New again' }
  ])
  render(<Dialog />)

  const [old, fresh] = screen.getAllByRole<HTMLInputElement>('checkbox')
  expect(old.checked).toBe(false)
  expect(fresh.checked).toBe(true)

  fireEvent.click(screen.getAllByRole('button')[1])
  await waitFor(() => expect(addNewApp).toHaveBeenCalledTimes(1))
  expect(addNewApp).toHaveBeenCalledWith(
    expect.objectContaining({
      title: 'New',
      launchUrl: 'uplay://launch/1/0',
      art_square: 'https://cover'
    })
  )
  expect(useAddGames.getState().games).toBeUndefined()
})
