import { readFile, stat } from 'fs/promises'
import { z } from 'zod'
import { genericSpawnWrapper } from '../os/processes'

/**
 * Strips specifically double quotes ("") from the start and end of a string
 */
function stripQuotes(stringMaybeWithQuotes: string): string {
  if (
    stringMaybeWithQuotes.startsWith('"') &&
    stringMaybeWithQuotes.endsWith('"')
  )
    return stringMaybeWithQuotes.slice(1, -1)
  return stringMaybeWithQuotes
}

async function osInfo_linux(): Promise<{ name: string; version?: string }> {
  let os_release_path: string | null = null
  for (const potPath of ['/run/host/os-release', '/etc/os-release']) {
    try {
      await stat(potPath)
      os_release_path = potPath
      break
    } catch {
      // We want to ignore errors here, since we're searching for a file that may not exist
    }
  }
  if (!os_release_path) return { name: 'Unknown Linux Distribution' }

  const os_release_contents = await readFile(os_release_path, 'utf-8')

  // see https://www.freedesktop.org/software/systemd/man/os-release.html
  const nameMatch = os_release_contents.match(/^NAME=(.*)/m)?.[1]
  const prettyNameMatch = os_release_contents.match(/^PRETTY_NAME=(.*)/m)?.[1]
  const versionMatch = os_release_contents.match(/^VERSION=(.*)/m)?.[1]
  const versionId = os_release_contents.match(/^VERSION_ID=(.*)/m)?.[1]
  const versionCodename = os_release_contents.match(
    /^VERSION_CODENAME=(.*)/m
  )?.[1]

  // The spec isn't clear on whether some of these fields can or should include
  // quotes, so we just accept everything and strip them out if they're there
  const osName = nameMatch
    ? stripQuotes(nameMatch)
    : prettyNameMatch
      ? stripQuotes(prettyNameMatch)
      : 'Linux'
  const osVersion = versionMatch
    ? stripQuotes(versionMatch)
    : versionId && versionCodename
      ? `${versionId} ${versionCodename}`
      : undefined
  if (osVersion) return { name: osName, version: osVersion }
  return { name: osName }
}

export { osInfo_linux }

const Win32_OperatingSystem = z.object({
  Caption: z.string(),
  Version: z.string()
})

async function osInfo_windows(): Promise<{ name: string; version?: string }> {
  const { stdout } = await genericSpawnWrapper('powershell', [
    'Get-CimInstance',
    '-Class',
    'Win32_OperatingSystem',
    '-Property',
    'Caption,Version',
    '|',
    'Select-Object',
    'Caption,Version',
    '|',
    'ConvertTo-Json',
    '-Compress'
  ])
  try {
    const w32_os = Win32_OperatingSystem.parse(JSON.parse(stdout))
    return { name: w32_os.Caption, version: w32_os.Version }
  } catch {
    return { name: 'Unknown Windows Version' }
  }
}

export { osInfo_windows }

async function getOsInfo(): Promise<{ name: string; version?: string }> {
  switch (process.platform) {
    case 'win32': {
      return osInfo_windows()
    }
    case 'linux': {
      return osInfo_linux()
    }
    case 'darwin':
      // FIXME: I'd like to return the OS's codename ("Monterey", "Ventura", and
      //        so on) here, but the only way for applications to obtain those
      //        seems to be scraping a license file (https://unix.stackexchange.com/questions/234104/get-osx-codename-from-command-line)
      return { name: 'macOS' }
    default:
      return { name: '' }
  }
}

export { getOsInfo }
