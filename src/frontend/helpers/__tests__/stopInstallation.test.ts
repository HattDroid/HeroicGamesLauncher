/**
 * @jest-environment jsdom
 */
import i18next from 'i18next'
import type { DialogModalOptions } from 'frontend/types'
import {
  getStopInstallationDialog,
  openStopInstallationDialog,
  shouldCloseStopInstallationDialog
} from '../stopInstallation'

type Progress = Parameters<typeof getStopInstallationDialog>[1]

const t = i18next.getFixedT('en', 'gamepage')

const actions = () => ({
  cancel: jest.fn(),
  keepProgress: jest.fn(),
  removeProgress: jest.fn()
})

const baseProgress: Progress = { eta: '', percent: 45, bytes: 512 }

describe('getStopInstallationDialog', () => {
  const keep = ['Keep installing', 'secondary']
  const stopAndKeep = ['Stop and keep files', 'primary']
  const stopAndDelete = ['Stop and delete files', 'danger']

  it.each<[string, Progress, boolean, boolean, string[][]]>([
    [
      'a running install',
      baseProgress,
      false,
      false,
      [keep, stopAndKeep, stopAndDelete]
    ],
    ['an update', baseProgress, false, true, [keep, stopAndKeep]],
    [
      'a queued download with progress',
      baseProgress,
      true,
      false,
      [keep, stopAndKeep, stopAndDelete]
    ],
    [
      'a queued download which reported bytes',
      { eta: '', percent: 0, bytes: 0 },
      true,
      false,
      [keep, stopAndKeep, stopAndDelete]
    ],
    [
      'a queued download without progress',
      { eta: '', percent: 0, bytes: undefined },
      true,
      false,
      [keep, ['Remove from queue', 'danger']]
    ]
  ])('has the buttons for %s', (_name, progress, queued, update, buttons) => {
    const dialog = getStopInstallationDialog(
      t,
      progress,
      actions(),
      queued,
      update
    )
    expect(dialog.buttons?.map(({ text, variant }) => [text, variant])).toEqual(
      buttons
    )
    expect(dialog.buttons?.[0].onClick).toBeUndefined()
    const isEmpty = buttons[1][0] === 'Remove from queue'
    expect(dialog.title).toBe(
      isEmpty ? 'Remove from queue' : 'Stop installing?'
    )
    expect(dialog.message).toContain(
      isEmpty ? 'Nothing has been downloaded yet' : 'Keep the files downloaded'
    )
  })

  it('removes the files only when asked to', () => {
    for (const [index, removes] of [
      [1, false],
      [2, true]
    ] as const) {
      const handlers = actions()
      getStopInstallationDialog(t, baseProgress, handlers).buttons?.[
        index
      ].onClick?.()

      expect(handlers.cancel).toHaveBeenCalledWith(removes)
      expect(handlers.keepProgress).toHaveBeenCalledTimes(removes ? 0 : 1)
      expect(handlers.removeProgress).toHaveBeenCalledTimes(removes ? 1 : 0)
    }
  })
})

describe('openStopInstallationDialog', () => {
  const api = {
    cancelDownload: jest.fn(),
    cancelQueuedDownload: jest.fn()
  }

  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    Object.assign(window, { api })
  })

  const open = (queued: boolean, progress: Progress) => {
    const showDialogModal = jest.fn<void, [DialogModalOptions]>()
    openStopInstallationDialog({
      appName: 'game',
      path: '/games/game',
      t,
      progress,
      showDialogModal,
      queued
    })
    return showDialogModal.mock.calls[0][0]
  }

  it('cancels the running download with the matching flag and keeps/removes progress', () => {
    const kept = open(false, baseProgress)
    kept.buttons?.[1].onClick?.()

    expect(api.cancelDownload).toHaveBeenLastCalledWith(false)
    expect(localStorage.getItem('game')).toContain('/games/game')

    const deleted = open(false, baseProgress)
    deleted.buttons?.[2].onClick?.()

    expect(api.cancelDownload).toHaveBeenLastCalledWith(true)
    expect(api.cancelQueuedDownload).not.toHaveBeenCalled()
    expect(localStorage.getItem('game')).toBeNull()
  })

  it('cancels a queued download by name with the matching flag', () => {
    const kept = open(true, baseProgress)
    kept.buttons?.[1].onClick?.()

    expect(api.cancelQueuedDownload).toHaveBeenLastCalledWith('game', false)

    const deleted = open(true, baseProgress)
    deleted.buttons?.[2].onClick?.()

    expect(api.cancelQueuedDownload).toHaveBeenLastCalledWith('game', true)
    expect(api.cancelDownload).not.toHaveBeenCalled()
  })

  it('removes a queued download without progress without deleting files', () => {
    const noProgress: Progress = { eta: '', percent: 0, bytes: undefined }
    localStorage.setItem('game', 'kept')
    const dialog = open(true, noProgress)

    expect(dialog.title).toBe('Remove from queue')
    dialog.buttons?.[1].onClick?.()

    expect(api.cancelQueuedDownload).toHaveBeenCalledWith('game', false)
    expect(api.cancelDownload).not.toHaveBeenCalled()
    expect(localStorage.getItem('game')).toBe('kept')
  })

  it('tags the dialog with the installing app name', () => {
    expect(open(false, baseProgress).stopInstallAppName).toBe('game')
  })
})

describe('shouldCloseStopInstallationDialog', () => {
  const open = { showDialog: true, stopInstallAppName: 'game' }

  it.each([
    ['closes when the install finished', open, 'game', 'done', true],
    ['closes when the install failed', open, 'game', 'error', true],
    ['stays for another game', open, 'other-game', 'done', false],
    ['stays while installing', open, 'game', 'installing', false],
    ['ignores other dialogs', { showDialog: true }, 'game', 'done', false],
    [
      'ignores a closed dialog',
      { ...open, showDialog: false },
      'game',
      'done',
      false
    ]
  ] as const)('%s', (_name, dialog, appName, status, closes) =>
    expect(shouldCloseStopInstallationDialog(dialog, appName, status)).toBe(
      closes
    )
  )
})
