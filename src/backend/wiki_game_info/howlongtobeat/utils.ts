import axios from 'axios'
import { logError, logInfo, LogPrefix } from 'backend/logger'
import type { Game } from 'common/types/game_manager'

export interface HeroicHowLongToBeatEntry {
  completionist: number
  mainStory: number
  mainExtra: number
  gameId?: number
  gameName?: string
  gameImageUrl?: string
  gameWebLink?: string
}

const HLTB_BASE_URL = 'https://howlongtobeat.com'

/** Both sites only answer to something that looks like a browser */
async function fetchPage(url: string): Promise<string | null> {
  const { status, data } = await axios.get<string>(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Accept:
        'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept-Encoding': 'gzip, deflate, br',
      Referer: new URL(url).origin,
      Connection: 'keep-alive',
      'Upgrade-Insecure-Requests': '1'
    },
    timeout: 10000,
    validateStatus: (status) => status < 500
  })
  return status === 200 ? data : null
}

async function getGameDataById(
  gameId: string
): Promise<HeroicHowLongToBeatEntry | null> {
  const html = await fetchPage(`${HLTB_BASE_URL}/game/${gameId}`)
  // Extract game data from Next.js props
  const nextData = html?.match(
    /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
  )?.[1]
  if (!nextData) return null

  const game = JSON.parse(nextData).props?.pageProps?.game?.data?.game?.[0]
  if (!game?.game_id) return null

  const toHours = (seconds?: number) => Math.round((seconds ?? 0) / 3600)
  return {
    mainStory: toHours(game.comp_main),
    mainExtra: toHours(game.comp_plus),
    completionist: toHours(game.comp_100),
    gameId: game.game_id,
    gameName: game.game_name || undefined,
    gameImageUrl: game.game_image
      ? `${HLTB_BASE_URL}/games/${game.game_image}`
      : undefined,
    gameWebLink: `${HLTB_BASE_URL}/game/${game.game_id}`
  }
}

/** GOG shows the times on its store pages */
async function getGogHLTBGameData(
  game: Game
): Promise<HeroicHowLongToBeatEntry | null> {
  const { storeUrl } = await game.getExtraInfo()
  const html = storeUrl && (await fetchPage(storeUrl))
  if (!html) return null

  const times = Object.fromEntries(
    [
      ...html.matchAll(
        /<span class="howlongtobeat-box__time"> ?([\d.]+) h ?<\/span><span class="howlongtobeat-box__name">([^<]+)<\/span>/g
      )
    ].map(([, hours, name]) => [name, Math.round(parseFloat(hours))])
  )
  const id = html.match(
    /<a target="_blank" href="https:\/\/howlongtobeat.com\/game\/(\d+)">/
  )?.[1]
  if (!id || !Object.keys(times).length) return null

  return {
    mainStory: times['Main'] ?? 0,
    mainExtra: times['Main + Sides'] ?? 0,
    completionist: times['Completionist'] ?? 0,
    gameId: Number(id),
    gameName: game.getGameInfo().title,
    gameWebLink: `${HLTB_BASE_URL}/game/${id}`
  }
}

export async function getHowLongToBeat(
  game: Game,
  hltbId?: string
): Promise<HeroicHowLongToBeatEntry | null> {
  const { title, runner } = game.getGameInfo()
  if (runner !== 'gog' && !hltbId) return null

  logInfo(`Getting HowLongToBeat data for ${title}`, LogPrefix.ExtraGameInfo)
  try {
    const data =
      runner === 'gog'
        ? await getGogHLTBGameData(game)
        : await getGameDataById(hltbId!)
    if (data) return data
    logInfo(`No HowLongToBeat data for ${title}`, LogPrefix.ExtraGameInfo)
  } catch (error) {
    logError(
      [`Error fetching HowLongToBeat data for ${title}:`, error],
      LogPrefix.ExtraGameInfo
    )
  }
  return null
}
