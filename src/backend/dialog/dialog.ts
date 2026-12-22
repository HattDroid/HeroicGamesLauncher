import { LogPrefix, logWarning } from 'backend/logger'
import { dialog, Notification } from 'electron'
import { ButtonOptions, DialogType } from 'common/types'
import { getMainWindow } from '../main_window'
import { sendFrontendMessage } from '../ipc'
import { isSteamDeckGameMode } from 'backend/constants/environment'

function showDialogBoxModalAuto({
  event,
  title,
  message,
  type,
  buttons
}: {
  event?: Electron.IpcMainInvokeEvent
  title: string
  message: string
  type: DialogType
  buttons?: Array<ButtonOptions>
}) {
  if (event) {
    event.sender.send('showDialog', title, message, type, buttons)
    return
  }

  try {
    sendFrontendMessage('showDialog', title, message, type, buttons)
  } catch (error) {
    logWarning(['showDialogBoxModalAuto:', error], LogPrefix.Backend)

    const window = getMainWindow()
    if (type === 'ERROR') {
      dialog.showErrorBox(title, message)
    } else if (window) {
      void dialog.showMessageBox(window, {
        title,
        message,
        buttons: buttons?.map(({ text }) => text) ?? []
      })
    }
  }
}

type NotifyType = {
  title: string
  body: string
}

function notify({ body, title }: NotifyType) {
  if (Notification.isSupported() && !isSteamDeckGameMode) {
    const mainWindow = getMainWindow()
    const notify = new Notification({
      body,
      title
    })

    notify.on('click', () => mainWindow?.show())
    notify.show()
  }
}

export { showDialogBoxModalAuto, notify }
