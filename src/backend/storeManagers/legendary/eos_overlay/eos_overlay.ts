import { dialog } from 'electron'
import { existsSync, readFileSync } from 'graceful-fs'
import { t } from 'i18next'
import { join } from 'path'

import { logError, LogPrefix, logWarning } from 'backend/logger'
import { callAbortController } from 'backend/utils/aborthandler/aborthandler'
import { sendGameStatusUpdate } from 'backend/utils'
import { libraryManagerMap } from '../..'
import { LegendaryCommand, ValidWinePrefix } from '../commands'
import { Path } from 'backend/schemas'
import { toolsPath } from 'backend/constants/paths'
import { legendaryConfigPath } from '../constants'
import { isLinux } from 'backend/constants/environment'

import type { CallRunnerOptions, GameStatus, Runner } from 'common/types'

const currentVersionPath = () =>
  join(legendaryConfigPath, 'overlay_version.json')
const installedVersionPath = () =>
  join(legendaryConfigPath, 'overlay_install.json')
const defaultInstallPath = () => join(toolsPath, 'eos_overlay')
const eosOverlayAppName = '98bc04bc842e4906993fd6d6644ffb8d'

type OverlayCommand = Extract<LegendaryCommand, { subcommand: 'eos-overlay' }>

const runLegendary = async (
  command: LegendaryCommand,
  options: Omit<CallRunnerOptions, 'abortId'> = {}
) =>
  libraryManagerMap['legendary'].runRunnerCommand(command, {
    ...options,
    abortId: eosOverlayAppName
  })

const isInstalled = () => existsSync(installedVersionPath())

const sendStatus = (status: GameStatus['status']) =>
  sendGameStatusUpdate({
    appName: eosOverlayAppName,
    runner: 'legendary',
    status
  })

function getStatus(): {
  isInstalled: boolean
  version?: string
  install_path?: string
} {
  if (!isInstalled()) {
    return { isInstalled: false }
  }

  const { version, install_path } = JSON.parse(
    readFileSync(installedVersionPath(), 'utf-8')
  )

  if (install_path !== defaultInstallPath()) {
    logWarning(
      'EOS Overlay is not installed in default location, permission issues might arise',
      LogPrefix.Legendary
    )
  }

  return { isInstalled: true, version, install_path }
}

async function getLatestVersion(): Promise<string> {
  if (!existsSync(currentVersionPath())) {
    // HACK: `overlay_version.json` isn't created when the overlay isn't installed
    if (!isInstalled()) {
      return ''
    }
    await updateInfo()
    if (!existsSync(currentVersionPath())) {
      logError(
        'EOS Overlay information not found after manual update. User is probably not logged in anymore',
        LogPrefix.Legendary
      )
      return ''
    }
  }
  const { buildVersion }: { buildVersion: string } = JSON.parse(
    readFileSync(currentVersionPath(), 'utf-8')
  ).data
  return buildVersion
}

async function updateInfo() {
  // Without the overlay being installed, this will do nothing at all.
  // So we can just skip running the command if that's the case
  if (!isInstalled()) {
    return
  }

  await runLegendary(
    { subcommand: 'status' },
    { logMessagePrefix: 'Updating EOS Overlay information' }
  )
}

/**
 * Installs the EOS overlay
 * @returns The error encountered when installing, if any
 */
async function install() {
  sendStatus(isInstalled() ? 'updating' : 'installing')

  const command: OverlayCommand = {
    subcommand: 'eos-overlay',
    action: 'install',
    '--path': Path.parse(defaultInstallPath())
  }

  let downloadSize = 0
  // Run download without -y to get the install size
  await runLegendary(command, {
    logMessagePrefix: 'Getting EOS Overlay install size',
    onOutput: (output: string) => {
      const size = output.match(/Download size: ([\d.]+) MiB/)?.[1]
      if (size) {
        downloadSize = parseFloat(size) * 1024 ** 2
        callAbortController(eosOverlayAppName)
      }
    }
  })

  const game = libraryManagerMap['legendary'].getGame(eosOverlayAppName)
  // The EOS Overlay doesn't support Ctrl-C-pausing, so it's fine to just do this
  game.setCurrentDownloadSize(downloadSize)

  // And now actually install it
  const { error } = await runLegendary(
    { ...command, '-y': true },
    {
      logMessagePrefix: 'Installing EOS Overlay',
      onOutput: (output: string) => {
        game.onInstallOrUpdateOutput('installing', output, downloadSize)
      }
    }
  )

  sendStatus('done')

  return error
}

/**
 * Removes the EOS overlay
 * Asks the user to confirm the removal
 * @returns True if the overlay was removed, False if it wasn't
 */
async function remove(): Promise<boolean> {
  const { response } = await dialog.showMessageBox({
    title: t(
      'setting.eosOverlay.removeConfirmTitle',
      'Confirm overlay removal'
    ),
    message: t(
      'setting.eosOverlay.removeConfirm',
      'Are you sure you want to uninstall the EOS overlay?'
    ),
    buttons: [t('box.yes'), t('box.no')]
  })
  if (response === 1) {
    return false
  }

  await runLegendary({
    '-y': true,
    subcommand: 'eos-overlay',
    action: 'remove'
  })
  return true
}

async function enable(
  appName: string
): Promise<{ wasEnabled: boolean; installNow?: boolean }> {
  if (!isInstalled()) {
    const { response } = await dialog.showMessageBox({
      title: t('setting.eosOverlay.notInstalledTitle', 'Overlay not installed'),
      message: t(
        'setting.eosOverlay.notInstalledMsg',
        'The EOS overlay is not installed. Do you want to install it now?'
      ),
      buttons: [t('box.yes'), t('box.no')]
    })
    // Installing the overlay requires some frontend work, so we can't just do it in the backend alone
    return { wasEnabled: false, installNow: response === 0 }
  }

  // Can't install the overlay if we don't have a valid prefix
  // FIXME: Notify the user about this
  const wasEnabled = await runForGame('enable', appName, {
    logMessagePrefix: 'Enabling EOS Overlay'
  })
  return { wasEnabled }
}

// If we don't have a valid prefix anymore, we have nothing to disable
const disable = async (appName: string) => {
  await runForGame('disable', appName, {
    logMessagePrefix: 'Disabling EOS Overlay'
  })
}

/** Returns false, running nothing, if the game's prefix is not valid */
async function runForGame(
  action: 'enable' | 'disable' | 'info',
  appName: string | undefined,
  options: Omit<CallRunnerOptions, 'abortId'>
): Promise<boolean> {
  const prefix = await getWinePrefixFolder(appName)
  if (prefix === false) return false

  const command: OverlayCommand = { subcommand: 'eos-overlay', action }
  if (prefix) command['--prefix'] = prefix

  await runLegendary(command, options)
  return true
}

/**
 * Checks if the EOS Overlay is enabled (either for a specific game on Linux or globally on Windows)
 * @param appName required on Linux, does nothing on Windows
 */
async function isEnabled(appName?: string): Promise<boolean> {
  let enabled = false
  await runForGame('info', appName, {
    logMessagePrefix: 'Checking if EOS Overlay is enabled',
    onOutput: (data: string) => {
      if (data.includes('Overlay enabled')) {
        enabled = data.includes('Yes')
        callAbortController(eosOverlayAppName)
      }
    }
  })
  return enabled
}

/**
 * Returns the path to the "real" Wineprefix folder (where "drive_c" and "user.reg" is) for a game
 * @returns null if a prefix can't be returned (we're not on Linux / don't have an AppName)
 * @returns false if parsing the prefix path failed (in other words there is a prefix path set, but it doesn't contain a valid prefix)
 * @returns ValidWinePrefix (a folder that is verified to contain a Wineprefix) otherwise
 */
async function getWinePrefixFolder(
  appName?: string,
  runner: Runner = 'legendary'
): Promise<ValidWinePrefix | null | false> {
  if (!isLinux || !appName) return null

  const { winePrefix, wineVersion } = await libraryManagerMap[runner]
    .getGame(appName)
    .getSettings()
  const prefixPath =
    wineVersion.type === 'proton' ? join(winePrefix, 'pfx') : winePrefix
  const maybePrefix = ValidWinePrefix.safeParse(prefixPath)
  return maybePrefix.success ? maybePrefix.data : false
}

export {
  getStatus,
  getLatestVersion,
  updateInfo,
  install,
  remove,
  enable,
  disable,
  isEnabled
}
