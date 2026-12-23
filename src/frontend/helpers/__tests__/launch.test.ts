/**
 * @jest-environment jsdom
 */
import type { DialogModalOptions } from 'frontend/types'

jest.mock('frontend/helpers', () => ({ getGameInfo: jest.fn() }))
jest.mock('..', () => ({ getGameInfo: jest.fn() }))

const launchGame = jest.fn()

beforeEach(() => {
  launchGame.mockResolvedValue({ status: 'done' })
  Object.assign(window, {
    api: {
      launch: launchGame,
      requestGameSettings: async () => Promise.resolve({}),
      getLaunchOptions: async () => Promise.resolve([])
    }
  })
})

/** Starts a game with an update, answers with a button or closes the dialog */
async function answerUpdateDialog(button?: number) {
  const { launch } = await import('../library')
  let dialog: DialogModalOptions = {}
  const result = launch({
    appName: 'game',
    runner: 'gog',
    t: ((key: string) => key) as never,
    hasUpdate: true,
    showDialogModal: (options) => {
      dialog = options
    }
  })
  while (!dialog.buttons) await new Promise((done) => setTimeout(done))
  // Like the dialog does it
  const { buttons, onClose } = dialog
  onClose?.()
  if (button !== undefined) buttons?.[button].onClick?.()
  await result
  return dialog
}

describe('the question about an update', () => {
  it.each([
    ['starts the game after a no', 1, 1],
    ['does not start it when closed', undefined, 0]
  ])('%s, and disappears', async (_name, button, launches) => {
    const dialog = await answerUpdateDialog(button)
    expect(dialog).toEqual({ showDialog: false })
    expect(launchGame).toHaveBeenCalledTimes(launches)
  })
})
