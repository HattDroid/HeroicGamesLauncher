import {
  InstallPlatform,
  AppSettings,
  GameInfo,
  InstallProgress,
  Runner,
  UpdateParams,
  LaunchOption
} from 'common/types'

import { TFunction } from 'i18next'
import { getGameInfo } from './index'
import { DialogModalOptions } from 'frontend/types'
import { confirmStoreStatus } from 'frontend/state/StoreStatusWarning'
import { openStopInstallationDialog } from './stopInstallation'

const storage: Storage = window.localStorage

type InstallArgs = {
  gameInfo: GameInfo
  installPath: string
  isInstalling: boolean
  previousProgress: InstallProgress | null
  progress: InstallProgress
  installDlcs?: Array<string>
  skippedDlcs?: Array<string>
  t: TFunction<'gamepage'>
  showDialogModal: (options: DialogModalOptions) => void
  setInstallPath?: (path: string) => void
  platformToInstall?: InstallPlatform
  sdlList?: Array<string>
  installLanguage?: string
  build?: string
  branch?: string
  zoomFileIds?: string[]
}

async function install({
  gameInfo,
  installPath,
  t,
  progress,
  isInstalling,
  previousProgress,
  setInstallPath,
  sdlList = [],
  installDlcs = [],
  skippedDlcs,
  installLanguage = 'en-US',
  platformToInstall = 'Windows',
  build,
  branch,
  zoomFileIds,
  showDialogModal
}: InstallArgs) {
  if (!installPath) {
    return
  }

  const { folder_name, is_installed, app_name: appName, runner } = gameInfo
  if (isInstalling) {
    // NOTE: This can't really happen, since `folder_name` can only be undefined if we got a
    //       SideloadGame from getGameInfo, but we can't "install" sideloaded games
    if (!folder_name) return
    return handleStopInstallation(
      appName,
      installPath,
      t,
      progress,
      runner,
      showDialogModal
    )
  }

  if (is_installed) {
    return
  }

  if (!(await confirmStoreStatus(gameInfo))) return

  if (installPath !== 'default') {
    if (setInstallPath) setInstallPath(installPath)
  }

  if (installPath === 'default') {
    const { defaultInstallPath }: AppSettings =
      await window.api.requestAppSettings()
    installPath = defaultInstallPath
  }

  // If the user changed the previous folder, the percentage should start from zero again.
  if (previousProgress && previousProgress.folder !== installPath) {
    storage.removeItem(appName)
  }

  return window.api.install({
    appName,
    path: installPath,
    installDlcs,
    skippedDlcs,
    sdlList,
    installLanguage,
    runner,
    platformToInstall,
    gameInfo,
    build,
    branch,
    zoomFileIds
  })
}

function handleStopInstallation(
  appName: string,
  path: string,
  t: TFunction<'gamepage'>,
  progress: InstallProgress,
  runner: Runner,
  showDialogModal: (options: DialogModalOptions) => void,
  queued = false
) {
  openStopInstallationDialog({
    appName,
    path,
    t,
    progress,
    showDialogModal,
    api: window.api,
    storage,
    queued
  })
}

const repair = async (appName: string, runner: Runner): Promise<void> =>
  window.api.repair(appName, runner)

type LaunchOptions = {
  appName: string
  t: TFunction<'gamepage'>
  launchArguments?: LaunchOption
  runner: Runner
  hasUpdate: boolean
  showDialogModal: (options: DialogModalOptions) => void
  args?: string[]
  notPlayableOffline?: boolean
}

type LaunchResult = {
  status: 'done' | 'error' | 'abort'
  error?: string
}

const launch = async (options: LaunchOptions): Promise<LaunchResult> => {
  const { appName, t, runner, hasUpdate, showDialogModal } = options

  /** Resolves with the answer which belongs to the clicked button */
  const ask = (
    title: string,
    message: string,
    answers: [text: string, answer: boolean][]
  ) =>
    new Promise<boolean>((resolve) =>
      showDialogModal({
        title,
        message,
        buttons: answers.map(([text, answer]) => ({
          text,
          onClick: () => resolve(answer)
        }))
      })
    )

  // Only Steam reports store status
  if (
    runner === 'steam' &&
    !(await confirmStoreStatus(await getGameInfo(appName, runner)))
  ) {
    return { status: 'abort' }
  }

  if (options.notPlayableOffline) {
    const playAnyway = await ask(
      t('gamepage:box.offline_warning.title', 'Offline Warning'),
      t(
        'gamepage:box.offline_warning.message',
        'This game might not work properly offline. Do you want to play anyway?'
      ),
      [
        [t('box.ok', 'OK'), false],
        [t('gamepage:box.offline_warning.playAnyway', 'Play Anyway'), true]
      ]
    )
    if (!playAnyway) return { status: 'abort' }
  }

  if (hasUpdate) {
    const { ignoreGameUpdates } = await window.api.requestGameSettings(appName)
    const update =
      !ignoreGameUpdates &&
      (await ask(
        t('gamepage:box.update.title'),
        t('gamepage:box.update.message'),
        [
          [t('gamepage:box.yes'), true],
          [t('box.no'), false]
        ]
      ))
    if (update) {
      const gameInfo = await getGameInfo(appName, runner)
      if (!gameInfo || gameInfo.runner === 'sideload') {
        return { status: 'error' }
      }
      void updateGame({ appName, runner, gameInfo })
      return { status: 'done' }
    }
  }

  let { launchArguments } = options
  if (!launchArguments) {
    const available = await window.api.getLaunchOptions(appName, runner)
    launchArguments = available[0]
    if (available.length > 1) {
      const { lastUsedLaunchOption } =
        await window.api.requestGameSettings(appName)
      launchArguments =
        lastUsedLaunchOption ?? (await selectLaunchOption(options, available))
      if (!launchArguments) return { status: 'done' }
    }
  }
  return window.api.launch({
    appName,
    runner,
    launchArguments,
    args: options.args,
    skipVersionCheck: hasUpdate
  })
}

const launchOptionLabel = (option: LaunchOption) => {
  if (option.type === 'dlc') return option.dlcTitle
  return option.type === 'altExe' ? option.executable : option.name
}

/** Lets the user choose, takes the first option after 10 seconds */
async function selectLaunchOption(
  { appName, t, showDialogModal }: LaunchOptions,
  available: LaunchOption[]
) {
  let countdown: ReturnType<typeof setInterval> | undefined

  const selected = await new Promise<LaunchOption | undefined>((resolve) => {
    let seconds = 10
    const show = () =>
      showDialogModal({
        message: t(
          'gamepage:box.selectLaunchOption.body',
          'Please select a launch option for this game (it can be changed later on the game settings):'
        ),
        title: t(
          'gamepage:box.selectLaunchOption.title',
          'Select Launch Option ({{seconds}}s)',
          { seconds }
        ),
        buttons: available.map((option) => ({
          text: launchOptionLabel(option),
          variant: 'secondary',
          onClick: () => resolve(option)
        })),
        // A click on a button closes the dialog first, so it has to win
        onClose: () => queueMicrotask(() => resolve(undefined))
      })

    show()
    countdown = setInterval(() => {
      seconds--
      if (seconds > 0) show()
      else resolve(available[0])
    }, 1000)
  })

  clearInterval(countdown)
  showDialogModal({ showDialog: false })
  if (selected) {
    window.api.setSetting({
      appName,
      key: 'lastUsedLaunchOption',
      value: selected
    })
  }
  return selected
}

const updateGame = (args: UpdateParams) => {
  return window.api.updateGame(args)
}

export const countGames = (list: GameInfo[] | undefined) => {
  if (!list) {
    return 0
  }
  const dlcCount = list.filter(
    (lib) => lib.runner !== 'sideload' && lib.install.is_dlc
  ).length
  const total = list.length - dlcCount
  return total > 0 ? total : 0
}

export const normalizeTitle = (title: string) => {
  return title.replace(/[^\w\s]/g, '').toLowerCase()
}

export const epicCategories = ['all', 'legendary', 'epic']
export const gogCategories = ['all', 'gog']
export const humbleBundleCategories = ['all', 'humble-bundle']
export const sideloadedCategories = ['all', 'sideload']
export const amazonCategories = ['all', 'nile', 'amazon']
export const zoomCategories = ['all', 'zoom']
export const itchioCategories = ['all', 'itchio']
export const steamCategories = ['all', 'steam']

export { handleStopInstallation, install, launch, repair, updateGame }
