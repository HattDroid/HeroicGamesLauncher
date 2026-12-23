import { Runner, Status } from 'common/types'
import { TFunction } from 'i18next'

type StatusArgs = {
  status: Status
  t: TFunction<'gamepage', undefined>
  runner: Runner
  statusContext?: string
  percent?: number
  size?: string
}

export function getStatusLabel({
  status,
  statusContext,
  t,
  runner,
  size,
  percent
}: StatusArgs): string {
  const paused = () => t('gamepage:status.paused', 'Paused')
  const percentage = `${Math.ceil(percent || 0)}%`

  // Functions, so that only the needed label gets translated
  const labels: Partial<Record<Status, () => string>> = {
    notSupportedGame: () =>
      t('gamepage:status.notSupportedGame', 'Not Supported'),
    notAvailable: () =>
      t('gamepage:status.gameNotAvailable', 'Game not available'),
    playing: () => t('gamepage:status.playing', 'Playing'),
    queued: () => t('gamepage:status.queued', 'Queued'),
    uninstalling: () => t('gamepage:status.uninstalling', 'Uninstalling'),
    updating: () =>
      statusContext === 'paused'
        ? paused()
        : `${t('gamepage:status.updating')} ${percentage}`,
    installing: () =>
      statusContext === 'paused'
        ? paused()
        : `${t('gamepage:status.downloading', 'Downloading')} ${percentage}`,
    extracting: () => t('gamepage:status.extracting', 'Extracting'),
    'syncing-saves': () => t('gamepage:status.syncingSaves', 'Syncing Saves'),
    moving: () => t('gamepage:gamecard.moving', 'Moving'),
    repairing: () => t('gamepage:gamecard.repairing', 'Repairing'),
    installed: () =>
      `${t('gamepage:status.installed')} ${runner === 'sideload' ? '' : size}`,
    launching: () => t('gamepage:status.launching', 'Launching'),
    winetricks: () =>
      t('gamepage:status.winetricks', 'Applying Winetricks fixes'),
    redist: () =>
      t('gamepage:status.redist', 'Installing Redistributables ({{redist}})', {
        redist: statusContext || ''
      })
  }

  return labels[status]?.() || t('gamepage:status.notinstalled')
}

const storage = window.localStorage
const nonAvailbleGames = storage.getItem('nonAvailableGames') || '[]'
const nonAvailbleGamesArray = JSON.parse(nonAvailbleGames)

export const isKnownAsNonAvailable = (appName: string): boolean =>
  nonAvailbleGamesArray.includes(appName)

export async function handleNonAvailableGames(appName: string, runner: Runner) {
  let gameAvailable: boolean

  try {
    gameAvailable = await window.api.isGameAvailable({
      appName,
      runner
    })
  } catch (error) {
    // A failed probe must not break the status: treat it as available.
    console.warn('Could not check whether the game is available', error)
    return true
  }

  if (!gameAvailable) {
    if (!nonAvailbleGamesArray.includes(appName)) {
      nonAvailbleGamesArray.push(appName)
      storage.setItem(
        'nonAvailableGames',
        JSON.stringify(nonAvailbleGamesArray)
      )
    }
  } else {
    if (nonAvailbleGamesArray.includes(appName)) {
      nonAvailbleGamesArray.splice(nonAvailbleGamesArray.indexOf(appName), 1)
      storage.setItem(
        'nonAvailableGames',
        JSON.stringify(nonAvailbleGamesArray)
      )
    }
  }
  return gameAvailable
}
