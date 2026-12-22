import { libraryManagerMap } from 'backend/storeManagers'
import { logError, LogPrefix, logWarning } from 'backend/logger'
import { isEpicServiceOffline, sendGameStatusUpdate } from '../utils'
import { DMStatus, InstallParams } from 'common/types'
import i18next from 'i18next'
import { notify, showDialogBoxModalAuto } from '../dialog/dialog'
import { isOnline } from '../online_monitor'
import pathModule from 'path'
import { existsSync, rmSync } from 'graceful-fs'
import { gogdlConfigPath } from 'backend/storeManagers/gog/constants'

type QueueResult = { status: DMStatus; error?: string }

async function runQueueElement(
  params: InstallParams,
  type: 'install' | 'update'
): Promise<QueueResult> {
  const { appName, path, runner } = params
  const isInstall = type === 'install'
  const game = libraryManagerMap[runner].getGame(appName)
  const { title } = game.getGameInfo()

  if (!isOnline()) {
    logWarning(
      `App offline, skipping ${type} for game '${title}'.`,
      LogPrefix.Backend
    )
    return { status: 'error' }
  }

  if (runner === 'legendary' && (await isEpicServiceOffline())) {
    showDialogBoxModalAuto({
      title: i18next.t('box.warning.title', 'Warning'),
      message: isInstall
        ? i18next.t(
            'box.warning.epic.install',
            'Epic servers are having major outage right now, the game cannot be installed!'
          )
        : i18next.t(
            'box.warning.epic.update',
            'Epic servers are having major outage right now, the game cannot be updated!'
          ),
      type: 'ERROR'
    })
    return { status: 'error' }
  }

  // With an old manifest the installation ends as soon as it's started
  if (isInstall && runner === 'gog') {
    const manifestPath = pathModule.join(gogdlConfigPath, 'manifests', appName)
    if (existsSync(manifestPath)) rmSync(manifestPath)
  }

  sendGameStatusUpdate({
    appName,
    runner,
    status: isInstall ? 'installing' : 'updating',
    ...(isInstall && { folder: path })
  })

  notify({
    title,
    body: isInstall
      ? i18next.t('notify.install.startInstall', 'Installation started')
      : i18next.t('notify.update.started', 'Update started')
  })

  const logFailure = (error: string) =>
    logError(
      [
        isInstall ? 'Installation of' : 'Update of',
        appName,
        'failed with:',
        error
      ],
      LogPrefix.DownloadManager
    )

  let aborted = false
  try {
    const { build, branch, installLanguage, installDlcs } = params
    const result: QueueResult = isInstall
      ? await game.install({
          path: path.replaceAll("'", ''),
          installDlcs,
          skippedDlcs: params.skippedDlcs,
          sdlList: (params.sdlList ?? []).filter((el) => el !== ''),
          platformToInstall: params.platformToInstall,
          installLanguage,
          build,
          branch,
          zoomFileIds: params.zoomFileIds
        })
      : await game.update({
          build,
          branch,
          language: installLanguage,
          dlcs: installDlcs,
          dependencies: params.dependencies
        })

    aborted = result.status === 'abort'
    if (result.status === 'error') logFailure(result.error ?? '')

    return { status: result.status }
  } catch (error) {
    logFailure(`${error}`)
    return { status: 'error' }
  } finally {
    // An abort is not a finish: pause keeps the element in the queue and
    // cancel reports through removeFromQueue.
    if (!aborted) sendGameStatusUpdate({ appName, runner, status: 'done' })
  }
}

const installQueueElement = async (params: InstallParams) =>
  runQueueElement(params, 'install')
const updateQueueElement = async (params: InstallParams) =>
  runQueueElement(params, 'update')

export { installQueueElement, updateQueueElement }
