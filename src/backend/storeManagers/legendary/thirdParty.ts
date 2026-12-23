import { LogPrefix, logWarning, logError } from 'backend/logger'
import { InstalledJsonMetadata } from 'common/types/legendary'
import { existsSync, readFileSync } from 'fs'
import { writeFile } from 'fs/promises'
import { thirdPartyInstalled } from './constants'

const readList = (): [appName: string, platform: string][] => {
  if (!existsSync(thirdPartyInstalled)) return []
  try {
    return JSON.parse(readFileSync(thirdPartyInstalled, 'utf-8'))
  } catch (error) {
    logWarning(
      ['Failed to read third-party-installed.json', error],
      LogPrefix.Legendary
    )
    return []
  }
}

const writeList = async (list: [string, string][]) => {
  try {
    await writeFile(thirdPartyInstalled, JSON.stringify(list), 'utf-8')
  } catch (error) {
    logError(
      ['Failed to write third-party-installed.json', error],
      LogPrefix.Legendary
    )
  }
}

const getInstalledGames = () =>
  readList().map(([app_name, platform]): [string, InstalledJsonMetadata] => [
    app_name,
    { app_name, platform } as InstalledJsonMetadata
  ])

const addInstalledGame = async (appName: string, platform: string) =>
  writeList([
    ...readList().filter(([name]) => name !== appName),
    [appName, platform]
  ])

const removeInstalledGame = async (appName: string) =>
  writeList(readList().filter(([name]) => name !== appName))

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
