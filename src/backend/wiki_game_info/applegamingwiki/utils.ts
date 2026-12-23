import { logInfo, LogPrefix } from 'backend/logger'
import { AppleGamingWikiInfo } from 'common/types'
import {
  agwGet,
  wikiFailureLogger
} from 'backend/wiki_game_info/pcgamingwiki/client'

const crossoverLinkIDRegEx = /codeweavers {2}= (\S+)/m
const crossoverRatingRegEx = /\|crossover {12}= (\S+)/m
const wineRatingRegEx = /\|wine {17}= (\S+)/m

type AppleGamingWikiSearchResponse = {
  query: { search: Array<{ pageid: string }> }
}

type AppleGamingWikiParseResponse = {
  parse: { wikitext?: { '*'?: string } }
}

const APPLE_GAMING_WIKI_API = 'https://www.applegamingwiki.com/w/api.php'

export async function getInfoFromAppleGamingWiki(
  title: string
): Promise<AppleGamingWikiInfo | null> {
  try {
    // applegamingwiki does not like "-" and mostly replaces it with ":"
    title = title.replace(' -', ':')

    logInfo(
      `Getting AppleGamingWiki data for ${title}`,
      LogPrefix.ExtraGameInfo
    )

    const id = await getPageID(title)

    if (!id) {
      return null
    }

    const wikitext = await getWikiText(id)

    return {
      crossoverRating: wikitext?.match(crossoverRatingRegEx)?.[1] ?? '',
      wineRating: wikitext?.match(wineRatingRegEx)?.[1] ?? '',
      crossoverLink: wikitext?.match(crossoverLinkIDRegEx)?.[1] ?? ''
    }
  } catch (error) {
    logAppleGamingWikiFailure(title, error)
    return null
  }
}

const logAppleGamingWikiFailure = wikiFailureLogger(
  'AppleGamingWiki',
  'compatibility data'
)

async function getPageID(title: string): Promise<string> {
  const { data } = await agwGet<AppleGamingWikiSearchResponse>(
    `${APPLE_GAMING_WIKI_API}?action=query&list=search&srsearch=${encodeURIComponent(
      title
    )}&format=json`
  )

  return data.query.search[0]?.pageid
}

async function getWikiText(id: string): Promise<string | null> {
  const { data } = await agwGet<AppleGamingWikiParseResponse>(
    `${APPLE_GAMING_WIKI_API}?action=parse&format=json&pageid=${id}&redirects=true&prop=wikitext`
  )

  return data.parse.wikitext?.['*'] || null
}
