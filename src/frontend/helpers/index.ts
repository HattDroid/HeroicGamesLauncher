import { getIntlLocale } from './games'
import type {
  InstallProgress,
  Runner,
  InstallPlatform,
  CloudSyncResult
} from 'common/types'

import * as fileSize from 'filesize'

const formatSize = fileSize.partial({ base: 2 }) as (arg: unknown) => string
// filesize throws on NaN/undefined, which would crash the whole page, so
// render nothing for missing or invalid sizes instead
export const size = (arg: unknown) =>
  arg != null && arg !== '' && Number.isFinite(Number(arg))
    ? formatSize(arg)
    : ''

const syncSaves = async (
  savesPath: string,
  appName: string,
  runner: Runner,
  arg?: string
): Promise<CloudSyncResult> => {
  return window.api.syncSaves({
    arg,
    path: savesPath,
    appName,
    runner
  })
}

const toStorePlatform = (
  platform: InstallPlatform,
  runner: Runner
): InstallPlatform => {
  if (runner === 'legendary') return platform
  if (platform === 'Mac') return 'osx'
  return platform === 'Windows' ? 'windows' : platform
}

const getInstallInfoResult = async (
  appName: string,
  runner: Runner,
  platform: InstallPlatform,
  build?: string,
  branch?: string
) =>
  window.api.getInstallInfoResult(
    appName,
    runner,
    toStorePlatform(platform, runner),
    build,
    branch
  )

const getInstallInfo = async (
  ...args: Parameters<typeof getInstallInfoResult>
) => (await getInstallInfoResult(...args)).info

function getProgress(progress?: InstallProgress | null): number {
  const percent = progress?.percent
  return Number(String(percent || 0).replace('%', ''))
}

function removeSpecialcharacters(text: string): string {
  const regexp = new RegExp(/[:|/|*|?|<|>|\\|&|{|}|%|$|@|`|!|™|+|'|"|®]/, 'gi')
  return text.replaceAll(regexp, '')
}

const storeNames: Record<Runner, string> = {
  legendary: 'Epic Games',
  gog: 'GOG',
  nile: 'Amazon Games',
  steam: 'Steam',
  sideload: 'Sideloaded',
  zoom: 'Zoom Platform',
  'humble-bundle': 'Humble Bundle',
  itchio: 'itch.io'
}

/** Where there is little space */
const shortStoreNames: Record<Runner, string> = {
  ...storeNames,
  legendary: 'Epic',
  nile: 'Amazon',
  zoom: 'ZOOM',
  'humble-bundle': 'Humble'
}

const getStoreName = (runner: Runner) => storeNames[runner]

/** The first available language, going by the order of the preferred ones */
function getPreferredInstallLanguage(
  available: string[],
  preferred: readonly string[]
) {
  for (const language of preferred) {
    const match = available.find((it) => it.startsWith(language))
    if (match) return match
  }
  return available[0]
}

export const {
  createNewWindow,
  getGameInfo,
  getGameSettings,
  kill: sendKill,
  notify,
  quit: handleQuit,
  writeConfig
} = window.api

export {
  getInstallInfo,
  getInstallInfoResult,
  getProgress,
  syncSaves,
  removeSpecialcharacters,
  getStoreName,
  shortStoreNames,
  getPreferredInstallLanguage,
  getIntlLocale
}
