/**
 * @jest-environment jsdom
 */
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'

import InstallationStep from '../steps/InstallationStep'

const mockReact = React

jest.mock('frontend/components/UI', () => ({
  Icon: () => null,
  LogPanel: ({ content }: { content: string }) =>
    mockReact.createElement('div', null, content)
}))

jest.mock('frontend/components/UI/Button', () => ({
  __esModule: true,
  default: ({
    children,
    onClick,
    disabled
  }: {
    children?: React.ReactNode
    onClick?: () => void
    disabled?: boolean
  }) =>
    mockReact.createElement(
      'button',
      { type: 'button', onClick, disabled },
      children
    )
}))

describe('InstallationStep', () => {
  const handleRunExe = jest.fn()
  const onSkip = jest.fn()

  const renderStep = (runningSetup: boolean) =>
    render(
      <InstallationStep
        appName="test-app"
        title="Test Game"
        handleRunExe={handleRunExe}
        onSkip={onSkip}
        runningSetup={runningSetup}
      />
    )

  beforeEach(() => {
    jest.clearAllMocks()
    Object.defineProperty(window, 'api', {
      configurable: true,
      value: {
        getLogContent: jest.fn(() => Promise.resolve(''))
      }
    })
  })

  it('offers no way to finish while the installer is still running', () => {
    renderStep(true)

    expect(screen.queryByRole('button', { name: 'Finish' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Skip waiting' }))
    expect(onSkip).toHaveBeenCalledTimes(1)
  })

  it('runs the installer from the idle state', () => {
    renderStep(false)

    fireEvent.click(screen.getByRole('button', { name: /^Run installer/ }))
    expect(handleRunExe).toHaveBeenCalledTimes(1)
  })
})
