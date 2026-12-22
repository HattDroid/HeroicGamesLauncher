import { split } from 'shlex'
import { Repositorys } from 'common/types'
import type {
  GameSettings,
  WineInstallation,
  WineVersionInfo
} from 'common/types'
import { steamCompatdataPrefix } from 'common/steamPrefix'
import {
  closeSync,
  existsSync,
  openSync,
  readSync,
  readdirSync
} from 'graceful-fs'
import { dirname } from 'path'
import type { SteamDrmInfo } from 'common/types/steam'
import { GlobalConfig } from 'backend/config'
import { logWarning, LogPrefix } from 'backend/logger'
import {
  installWineVersion,
  updateWineVersionInfos
} from 'backend/wine/manager/utils'
import { notify } from 'backend/dialog/dialog'
import { t } from 'i18next'
import { getSteamRuntimeStatus, runAurelia } from './aurelia'

/** Aurelia's placeholder for the game command. */
const COMMAND_MARKER = '%command%'

const SAFE_TOKEN = /^[A-Za-z0-9_@%+=:,./-]+$/
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/

/** Quote a word for Aurelia's parser. */
export function quoteToken(token: string): string {
  if (token !== '' && SAFE_TOKEN.test(token)) return token
  return `'${token.replaceAll("'", `'\\''`)}'`
}

interface AureliaLaunchOptionsInput {
  /** Environment variables for the game. */
  env: Record<string, string>
  /** Wrapper command words, outermost first. */
  wrappers: string[]
  /** Heroic's "Game arguments" field. */
  launcherArgs?: string
}

interface AureliaLaunchOptions {
  /** Line for `config game`; empty: none. */
  line: string
  /** Environment names Aurelia can't accept. */
  skippedEnv: string[]
}

/** Wine's DLL override variable. */
const DLL_OVERRIDES = 'WINEDLLOVERRIDES'

interface SteamLine {
  env: [string, string][]
  wrappers: string[]
  args: string[]
}

/** Split a Steam launch line around `%command%`. */
export function parseSteamLaunchLine(line: string): SteamLine | undefined {
  if (!line.includes(COMMAND_MARKER)) return undefined
  return splitSteamLine(line)
}

/** `NAME=value` with a shell name. */
function envAssignment(token: string): [string, string] | undefined {
  const eq = token.indexOf('=')
  if (eq < 0) return undefined
  const name = token.slice(0, eq)
  return ENV_NAME.test(name) ? [name, token.slice(eq + 1)] : undefined
}

/** Split a line around `%command%`. */
function splitSteamLine(line: string): SteamLine | undefined {
  const at = line.indexOf(COMMAND_MARKER)
  try {
    const before = split(line.slice(0, at))
    const args = split(line.slice(at + COMMAND_MARKER.length))
    const env: [string, string][] = []
    while (before.length) {
      const assignment = envAssignment(before[0])
      if (!assignment) break
      env.push(assignment)
      before.shift()
    }
    return { env, wrappers: before, args }
  } catch {
    return undefined
  }
}

/** Steam-style launch line for Aurelia. */
export function buildAureliaLaunchOptions({
  env,
  wrappers,
  launcherArgs = ''
}: AureliaLaunchOptionsInput): AureliaLaunchOptions {
  const skippedEnv: string[] = []
  const merged = new Map<string, string>()
  for (const [name, value] of Object.entries(env)) {
    if (!ENV_NAME.test(name)) {
      skippedEnv.push(name)
      continue
    }
    merged.set(name, value)
  }

  const args = launcherArgs.trim()
  const user = args.includes(COMMAND_MARKER) ? splitSteamLine(args) : undefined
  if (args.includes(COMMAND_MARKER) && !user) {
    // Unparsable; Aurelia reports it.
    const prefix = [...envWords(merged), ...wrappers.map(quoteToken)]
    return { line: [...prefix, args].join(' '), skippedEnv }
  }

  for (const [name, value] of user?.env ?? []) {
    const heroic = merged.get(name)
    if (name === DLL_OVERRIDES && heroic) {
      // Later entries win per DLL.
      merged.set(name, [heroic, value].filter(Boolean).join(';'))
    } else {
      merged.set(name, value)
    }
  }

  const prefix = [
    ...envWords(merged),
    ...[...wrappers, ...(user?.wrappers ?? [])].map(quoteToken)
  ]
  const argWords = (user ? user.args : args ? split(args) : []).map(quoteToken)
  if (!prefix.length && !user) {
    return { line: argWords.join(' '), skippedEnv }
  }
  const line = [...prefix, COMMAND_MARKER, ...argWords].join(' ')
  return { line, skippedEnv }
}

function envWords(env: Map<string, string>): string[] {
  return [...env].map(([name, value]) => `${name}=${quoteToken(value)}`)
}

/** Aurelia args for a custom prefix. */
export function aureliaPrefixArgs(
  dir: string | undefined,
  home: string
): string[] {
  const trimmed = dir?.trim()
  if (!trimmed) return ['--no-prefix']
  // Expand a leading ~ only.
  return ['--prefix', trimmed.replace(/^~(?=\/|$)/, home)]
}

/** Steam prefix for Heroic's Wine tools. */
export function steamToolPrefix(
  settings: Pick<GameSettings, 'steamPrefix' | 'wineVersion'>,
  installPath: string | undefined,
  appId: string,
  home: string
): string | undefined {
  const [, custom] = aureliaPrefixArgs(settings.steamPrefix, home)
  const compatdata = custom || steamCompatdataPrefix(installPath, appId)
  if (!compatdata) return undefined
  return settings.wineVersion?.type === 'proton'
    ? compatdata
    : `${compatdata}/pfx`
}

const PE_HEADER_SIZE = 16 * 1024

/** Section names of a Windows PE file, or undefined when it is not one. */
export function readPeSections(path: string): string[] | undefined {
  let fd: number | undefined
  try {
    fd = openSync(path, 'r')
    const buffer = Buffer.alloc(PE_HEADER_SIZE)
    const bytes = readSync(fd, buffer, 0, buffer.length, 0)
    if (bytes < 0x40) return undefined
    const header = buffer.subarray(0, bytes)
    if (header.readUInt16LE(0) !== 0x5a4d) return undefined

    const pe = header.readUInt32LE(0x3c)
    if (pe + 24 > header.length) return undefined
    if (header.toString('latin1', pe, pe + 4) !== 'PE\0\0') return undefined

    const sectionCount = header.readUInt16LE(pe + 6)
    const optionalSize = header.readUInt16LE(pe + 20)
    let offset = pe + 24 + optionalSize
    const sections: string[] = []
    for (let index = 0; index < sectionCount; index++) {
      if (offset + 8 > header.length) return undefined
      sections.push(
        header.toString('latin1', offset, offset + 8).replace(/\0+$/, '')
      )
      offset += 40
    }
    return sections
  } catch {
    return undefined
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}

function hasFile(directory: string, name: string): boolean {
  try {
    return readdirSync(directory).some(
      (entry) => entry.toLowerCase() === name.toLowerCase()
    )
  } catch {
    return false
  }
}

function hasSteamApi(installPath: string, executable: string): boolean {
  const directories = new Set([installPath, dirname(executable)])
  for (const directory of directories) {
    if (
      hasFile(directory, 'steam_api.dll') ||
      hasFile(directory, 'steam_api64.dll')
    ) {
      return true
    }
  }
  return false
}

/** Steam DRM and Steamworks markers on an installed game's launch executable. */
export function detectSteamDrm(
  installPath: string,
  executable: string
): SteamDrmInfo {
  const steamworks = hasSteamApi(installPath, executable)
  if (!existsSync(executable)) {
    return { steamDrm: false, steamworks, scanned: false, storeChecked: false }
  }
  const sections = readPeSections(executable)
  if (!sections) {
    return { steamDrm: false, steamworks, scanned: false, storeChecked: false }
  }
  return {
    steamDrm: sections.some((section) => section.toLowerCase() === '.bind'),
    steamworks,
    scanned: true,
    storeChecked: false
  }
}

/** GPTK cannot host the Windows Steam client reliably. */
export function isGptkRunner(path: string | undefined): boolean {
  return !!path && /game-porting-toolkit|gptk/i.test(path)
}

/**
 * Wine that should host the Windows Steam runtime: DXMT builds first, then
 * CrossOver, then any other plain Wine. GPTK is never a candidate.
 */
export function selectSteamRuntimeRunner(
  wines: WineInstallation[]
): WineInstallation | undefined {
  const playable = wines.filter((wine) => wine.bin && wine.type !== 'toolkit')
  return (
    playable.find((wine) => wine.type === 'wine' && /dxmt/i.test(wine.name)) ??
    playable.find((wine) => wine.type === 'crossover') ??
    playable.find((wine) => wine.type === 'wine')
  )
}

const STEAM_WINE_EXIT_DELAY_MS = 10_000
let stopTimer: NodeJS.Timeout | undefined

/** Stop a pending automatic Steam-Wine shutdown. */
export function cancelSteamWineStop(): void {
  if (stopTimer) {
    clearTimeout(stopTimer)
    stopTimer = undefined
  }
}

/** Stop the Steam-Wine client once no game is using it. */
export function scheduleSteamWineStop(isBusy: () => boolean): void {
  cancelSteamWineStop()
  stopTimer = setTimeout(() => {
    stopTimer = undefined
    if (isBusy()) return
    void runAurelia(['steam-wine', 'stop']).catch((error) => {
      logWarning(
        ['Failed to stop the Windows Steam client', String(error)],
        LogPrefix.Steam
      )
    })
  }, STEAM_WINE_EXIT_DELAY_MS)
  stopTimer.unref?.()
}

async function latestWineStaging(): Promise<WineVersionInfo | undefined> {
  const releases = await updateWineVersionInfos(
    true,
    [Repositorys.WINESTAGINGMACOS],
    10
  )
  return releases
    .filter(
      (release) => release.type === 'Wine-Staging-macOS' && !!release.download
    )
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0]
}

/**
 * Pick a Wine for the Windows Steam client. Downloads the latest Wine Staging
 * when none is installed and `allowDownload` is set.
 */
export async function ensureSteamWineRunner(
  allowDownload = true
): Promise<void> {
  const status = await getSteamRuntimeStatus()
  if (status.runnerConfigured && !isGptkRunner(status.runnerPath)) {
    return
  }

  let candidate = selectSteamRuntimeRunner(
    await GlobalConfig.get().getAlternativeWine()
  )
  if (!candidate?.bin && allowDownload) {
    const release = await latestWineStaging()
    if (!release) {
      throw new Error('No Wine Staging release is available to download.')
    }
    notify({ title: release.version, body: t('notify.install.startInstall') })
    const result = await installWineVersion(release, () => {})
    notify({
      title: release.version,
      body:
        result === 'success'
          ? t('notify.install.finished')
          : t('notify.install.error')
    })
    if (result !== 'success') {
      throw new Error(`Failed to install ${release.version}.`)
    }
    candidate = selectSteamRuntimeRunner(
      await GlobalConfig.get().getAlternativeWine()
    )
  }
  if (!candidate?.bin) {
    if (!allowDownload) {
      return
    }
    throw new Error(
      'Could not find a Wine build for the Windows Steam runtime.'
    )
  }
  logWarning(
    ['Configuring the Windows Steam runtime to use', candidate.bin],
    LogPrefix.Steam
  )
  await runAurelia(['config', 'steam-wine-runner', candidate.bin])
}
