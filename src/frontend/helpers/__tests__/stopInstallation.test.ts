import i18next from 'i18next'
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
    expect(
      dialog.buttons?.map(({ text, variant }) => [text, variant])
    ).toEqual(buttons)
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
  const makeApi = () => ({
    cancelDownload: jest.fn(),
    cancelQueuedDownload: jest.fn()
  })

  const makeStorage = () => ({
    setItem: jest.fn(),
    removeItem: jest.fn()
  })

  const open = (
    queued: boolean,
    progress: Progress,
    api = makeApi(),
    storage = makeStorage()
  ) => {
    const dialogs: Array<ReturnType<typeof getStopInstallationDialog>> = []

    openStopInstallationDialog({
      appName: 'game',
      path: '/games/game',
      t,
      progress,
      showDialogModal: (options) => dialogs.push(options),
      api,
      storage,
      queued
    })

    return { dialog: dialogs[0], api, storage }
  }

  it('cancels the running download with the matching flag and keeps/removes progress', () => {
    const kept = open(false, baseProgress)
    kept.dialog.buttons?.[1].onClick?.()

    expect(kept.api.cancelDownload).toHaveBeenCalledWith(false)
    expect(kept.api.cancelQueuedDownload).not.toHaveBeenCalled()
    expect(kept.storage.setItem).toHaveBeenCalledWith(
      'game',
      expect.stringContaining('/games/game')
    )

    const deleted = open(false, baseProgress)
    deleted.dialog.buttons?.[2].onClick?.()

    expect(deleted.api.cancelDownload).toHaveBeenCalledWith(true)
    expect(deleted.storage.removeItem).toHaveBeenCalledWith('game')
  })

  it('cancels a queued download by name with the matching flag', () => {
    const kept = open(true, baseProgress)
    kept.dialog.buttons?.[1].onClick?.()

    expect(kept.api.cancelQueuedDownload).toHaveBeenCalledWith('game', false)
    expect(kept.api.cancelDownload).not.toHaveBeenCalled()

    const deleted = open(true, baseProgress)
    deleted.dialog.buttons?.[2].onClick?.()

    expect(deleted.api.cancelQueuedDownload).toHaveBeenCalledWith('game', true)
  })

  it('removes a queued download without progress without deleting files', () => {
    const noProgress: Progress = { eta: '', percent: 0, bytes: undefined }
    const result = open(true, noProgress)

    expect(result.dialog.title).toBe('Remove from queue')
    result.dialog.buttons?.[1].onClick?.()

    expect(result.api.cancelQueuedDownload).toHaveBeenCalledWith('game', false)
    expect(result.api.cancelDownload).not.toHaveBeenCalled()
    expect(result.storage.setItem).not.toHaveBeenCalled()
    expect(result.storage.removeItem).not.toHaveBeenCalled()
  })

  it('tags the dialog with the installing app name', () => {
    const result = open(false, baseProgress)
    expect(result.dialog.stopInstallAppName).toBe('game')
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
