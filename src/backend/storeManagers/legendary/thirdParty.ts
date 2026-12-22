import { LogPrefix, logWarning, logError } from 'backend/logger'
import { InstalledJsonMetadata } from 'common/types/legendary'
import { existsSync, readFileSync } from 'fs'
import { readFile, writeFile } from 'fs/promises'
import { thirdPartyInstalled } from './constants'

const getInstalledGames = (): [string, InstalledJsonMetadata][] => {
  if (existsSync(thirdPartyInstalled)) {
    try {
      const thirdPartyData = JSON.parse(
        readFileSync(thirdPartyInstalled, 'utf-8')
      ) as [string, string][]

      const installObjects: [string, InstalledJsonMetadata][] =
        thirdPartyData.map(([app_name, platform]) => [
          app_name,
          { app_name, platform } as InstalledJsonMetadata
        ])

      return installObjects
    } catch (error) {
      logWarning(
        ['Failed to read third-party-installed.json', error],
        LogPrefix.Legendary
      )
    }
  }
  return []
}

const addInstalledGame = async (appName: string, platform: string) => {
  const installedAppNames = []

  if (existsSync(thirdPartyInstalled)) {
    try {
      const buffer = await readFile(thirdPartyInstalled, 'utf-8')
      installedAppNames.push(...(JSON.parse(buffer) as [string, string][]))
    } catch (err) {
      logWarning(
        `Failed to read third-party-installed.json ${err}`,
        LogPrefix.Legendary
      )
    }
  }
  installedAppNames.push([appName, platform])

  try {
    await writeFile(
      thirdPartyInstalled,
      JSON.stringify(installedAppNames),
      'utf-8'
    )
  } catch (err) {
    logError(
      `Failed to write third-party-installed.json ${err}`,
      LogPrefix.Legendary
    )
  }
}

const removeInstalledGame = async (appName: string) => {
  const installedAppNames = []
  try {
    const buffer = await readFile(thirdPartyInstalled, 'utf-8')
    installedAppNames.push(...(JSON.parse(buffer) as [string, string][]))
  } catch (err) {
    logWarning(
      ['Failed to read third-party-installed.json:', err],
      LogPrefix.Legendary
    )
  }
  const index = installedAppNames.findIndex((a) => a[0] === appName)
  installedAppNames.splice(index, 1)

  try {
    await writeFile(
      thirdPartyInstalled,
      JSON.stringify(installedAppNames),
      'utf-8'
    )
  } catch (e) {
    logError(
      ['Failed to write third-party-installed.json:', e],
      LogPrefix.Legendary
    )
  }
}

export default { getInstalledGames, addInstalledGame, removeInstalledGame }

const ACRONYMS = new Set([
  'RPG',
  'JRPG',
  'ARPG',
  'CRPG',
  'MMO',
  'MMORPG',
  'FPS',
  'TPS',
  'RTS',
  'MOBA',
  'VR',
  '2D',
  '3D'
])

function formatEpicTag(tag: string): string {
  const words = tag
    .trim()
    .split(/[_\s]+/)
    .filter(Boolean)

  return words
    .map((word, index) => {
      const upper = word.toUpperCase()
      if (ACRONYMS.has(upper)) {
        return upper
      }
      const lower = word.toLowerCase()
      return index === 0
        ? lower.charAt(0).toUpperCase() + lower.slice(1)
        : lower
    })
    .join(' ')
}

export function formatEpicTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) {
    return []
  }

  const formatted = tags
    .filter((tag): tag is string => typeof tag === 'string')
    .map(formatEpicTag)
    .filter(Boolean)

  return [...new Set(formatted)]
}
