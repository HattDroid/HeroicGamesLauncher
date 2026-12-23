import type { AxiosError } from 'axios'
import type { ProtonDBCompatibilityInfo, SteamDeckComp } from 'common/types'
import { axiosClient } from 'backend/utils'
import { logError, LogPrefix } from 'backend/logger'

async function fetchRating<Data>(
  source: string,
  steamID: string,
  url: string
): Promise<Data | null> {
  try {
    return (await axiosClient.get<Data>(url)).data
  } catch (error) {
    logError(
      [
        `Was not able to get ${source} data for ${steamID}`,
        (error as AxiosError).response?.data
      ],
      LogPrefix.ExtraGameInfo
    )
    return null
  }
}

export async function getInfoFromProtonDB(
  steamID?: string
): Promise<ProtonDBCompatibilityInfo | null> {
  if (!steamID) return null
  const data = await fetchRating<{ tier?: string }>(
    'ProtonDB',
    steamID,
    `https://www.protondb.com/api/v1/reports/summaries/${steamID}.json`
  )
  return data?.tier ? { level: data.tier } : null
}

export async function getSteamDeckComp(
  steamID?: string
): Promise<SteamDeckComp | null> {
  if (!steamID) return null
  const data = await fetchRating<{ results?: { resolved_category?: number } }>(
    'Steam Deck',
    steamID,
    `https://store.steampowered.com/saleaction/ajaxgetdeckappcompatibilityreport?nAppID=${steamID}`
  )
  const category = data?.results?.resolved_category
  return typeof category === 'number' ? { category } : null
}
