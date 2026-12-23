import type { TFunction } from 'i18next'
import type { ButtonOptions, InstallProgress, Status } from 'common/types'
import type { DialogModalOptions } from 'frontend/types'

type StopInstallationActions = {
  cancel: (removeDownloaded: boolean) => void
  keepProgress: () => void
  removeProgress: () => void
}

export function getStopInstallationDialog(
  t: TFunction<'gamepage'>,
  progress: InstallProgress,
  actions: StopInstallationActions,
  queued = false,
  isUpdate = false
): DialogModalOptions {
  const title = t('gamepage:box.stopInstall.title')
  const keepInstalling: ButtonOptions = {
    text: t('gamepage:box.stopInstall.keepInstalling'),
    variant: 'secondary'
  }
  const hasProgress = Boolean(progress.percent) || progress.bytes !== undefined

  if (queued && !hasProgress) {
    return {
      title: t('gamepage:box.stopInstall.titleQueued'),
      message: t('gamepage:box.stopInstall.messageQueued'),
      buttonLayout: 'inline',
      buttons: [
        keepInstalling,
        {
          text: t('gamepage:box.stopInstall.removeFromQueue'),
          variant: 'danger',
          onClick: () => actions.cancel(false)
        }
      ]
    }
  }

  return {
    title,
    message: t('gamepage:box.stopInstall.message'),
    buttonLayout: 'inline',
    buttons: [
      keepInstalling,
      {
        text: t('gamepage:box.stopInstall.stopKeepFiles'),
        variant: 'primary',
        onClick: () => {
          actions.keepProgress()
          actions.cancel(false)
        }
      },
      // The files of an update are the installed game
      ...(isUpdate
        ? []
        : [
            {
              text: t('gamepage:box.stopInstall.stopDeleteFiles'),
              variant: 'danger' as const,
              onClick: () => {
                actions.removeProgress()
                actions.cancel(true)
              }
            }
          ])
    ]
  }
}

export function openStopInstallationDialog({
  appName,
  path,
  t,
  progress,
  showDialogModal,
  queued = false,
  isUpdate = false
}: {
  appName: string
  path: string
  t: TFunction<'gamepage'>
  progress: InstallProgress
  showDialogModal: (options: DialogModalOptions) => void
  queued?: boolean
  isUpdate?: boolean
}): void {
  showDialogModal({
    ...getStopInstallationDialog(
      t,
      progress,
      {
        cancel: (removeDownloaded) =>
          queued
            ? window.api.cancelQueuedDownload(appName, removeDownloaded)
            : window.api.cancelDownload(removeDownloaded),
        keepProgress: () =>
          localStorage.setItem(
            appName,
            JSON.stringify({ ...progress, folder: path })
          ),
        removeProgress: () => localStorage.removeItem(appName)
      },
      queued,
      isUpdate
    ),
    stopInstallAppName: appName
  })
}

export function shouldCloseStopInstallationDialog(
  dialogModalOptions: DialogModalOptions,
  appName: string,
  status: Status
): boolean {
  return (
    ['error', 'done'].includes(status) &&
    Boolean(dialogModalOptions.showDialog) &&
    dialogModalOptions.stopInstallAppName === appName
  )
}
