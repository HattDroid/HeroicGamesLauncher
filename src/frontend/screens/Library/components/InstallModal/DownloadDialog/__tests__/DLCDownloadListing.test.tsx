/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { DLCInfo } from 'common/types/legendary'
import { DLCDownloadListing } from '../DLCDownloadListing'

const dlcs = [
  { app_name: 'dlc-1', title: 'DLC One' },
  { app_name: 'dlc-2', title: 'DLC Two' }
] as DLCInfo[]

const renderPanel = (dlcsToInstall: string[], setDlcsToInstall = jest.fn()) =>
  render(
    <DLCDownloadListing
      DLCList={dlcs}
      dlcsToInstall={dlcsToInstall}
      setDlcsToInstall={setDlcsToInstall}
    />
  )

const masterCheckbox = () => {
  const element = screen.getByLabelText('Install all DLCs')
  if (!(element instanceof HTMLInputElement)) {
    throw new Error('Expected the master DLC checkbox')
  }
  return element
}

describe('DLC master toggle', () => {
  it('is off when nothing is selected', () => {
    renderPanel([])

    expect(masterCheckbox().checked).toBe(false)
    expect(masterCheckbox().indeterminate).toBe(false)
  })

  it('is mixed when part of the list is selected', () => {
    renderPanel(['dlc-1'])

    expect(masterCheckbox().checked).toBe(false)
    expect(masterCheckbox().indeterminate).toBe(true)
    expect(masterCheckbox().getAttribute('aria-checked')).toBe('mixed')
  })

  it('is on when every DLC is selected', () => {
    renderPanel(['dlc-1', 'dlc-2'])

    expect(masterCheckbox().checked).toBe(true)
    expect(masterCheckbox().indeterminate).toBe(false)
  })

  it('selects every DLC from none', () => {
    const setDlcsToInstall = jest.fn()
    renderPanel([], setDlcsToInstall)

    fireEvent.click(masterCheckbox())

    expect(setDlcsToInstall).toHaveBeenCalledWith(['dlc-1', 'dlc-2'])
  })

  it('clears the selection when everything is selected', () => {
    const setDlcsToInstall = jest.fn()
    renderPanel(['dlc-1', 'dlc-2'], setDlcsToInstall)

    fireEvent.click(masterCheckbox())

    expect(setDlcsToInstall).toHaveBeenCalledWith([])
  })

  it('selects everything from a partial selection', () => {
    const setDlcsToInstall = jest.fn()
    renderPanel(['dlc-1'], setDlcsToInstall)

    fireEvent.click(masterCheckbox())

    expect(setDlcsToInstall).toHaveBeenCalledWith(['dlc-1', 'dlc-2'])
  })
})
