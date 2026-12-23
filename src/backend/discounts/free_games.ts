import axios from 'axios'
import { app, shell } from 'electron'
import i18next from 'i18next'

import { backendEvents } from 'backend/backend_events'
import CacheStore from 'backend/cache'
import { GlobalConfig } from 'backend/config'
import { notify } from 'backend/dialog/dialog'
import { addHandler } from 'backend/ipc'
import { logWarning, LogPrefix } from 'backend/logger'
import {
  FREE_GAME_STORES,
  type FreeGame,
  type FreeGameStore
} from 'common/types/discounts'

// The feeds of LootScraper, https://eikowagenknecht.com/lootscraper/
const FEED_URL = 'https://feed.phenx.de/lootscraper'
const CACHE_MS = 60 * 60_000
const CHECK_MS = 6 * 60 * 60_000

const ENTITIES: Record<string, string> = {
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  amp: '&'
}
const decode = (text = '') =>
  text.replace(/&(#x?)?(\w+);/gi, (all: string, type: string, value: string) =>
    type
      ? String.fromCodePoint(parseInt(value, type.length === 2 ? 16 : 10))
      : (ENTITIES[value] ?? all)
  )

export function parseFeed(feed: string, store: FreeGameStore): FreeGame[] {
  return feed
    .split('<entry>')
    .slice(1)
    .flatMap((entry): FreeGame[] => {
      const find = (pattern: RegExp) => decode(pattern.exec(entry)?.[1])
      const id = find(/<id>(.*?)<\/id>/)
      const url = find(/<link href="(.*?)"/)
      if (!id || !url.startsWith('https://')) return []
      const until = find(/valid to:<\/b> (\d{4}-\d\d-\d\d \d\d:\d\d)/)
      // "Epic Games (Game, PC) - Title"
      const title = find(/<title>(.*?)<\/title>/).replace(/^.*?\) - /, '')
      return [
        {
          id,
          store,
          url,
          title,
          image: find(/<img src="(.*?)"/),
          until: until && `${until.replace(' ', 'T')}Z`
        }
      ]
    })
}

let cached: { at: number; games: Promise<FreeGame[]> } | undefined

async function fetchGames() {
  const feeds = await Promise.allSettled(
    FREE_GAME_STORES.map(async (store) => {
      const url = `${FEED_URL}_${store}_game.xml`
      const { data } = await axios.get<string>(url, {
        responseType: 'text',
        timeout: 15_000,
        headers: { 'User-Agent': `ZeroGameLauncher/${app.getVersion()}` }
      })
      return parseFeed(data, store)
    })
  )
  const failed = feeds.filter((feed) => feed.status === 'rejected')
  for (const { reason } of failed) {
    logWarning(['Could not load free games:', reason], LogPrefix.Backend)
  }
  if (failed.length === feeds.length) throw new Error('No feed could be loaded')
  return feeds.flatMap((feed) =>
    feed.status === 'fulfilled' ? feed.value : []
  )
}

async function getFreeGames(): Promise<FreeGame[]> {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    const games = fetchGames()
    cached = { at: Date.now(), games }
    games.catch(() => (cached = undefined))
  }
  const now = new Date().toISOString()
  return (await cached.games).filter(({ until }) => !until || until > now)
}

const seenStore = new CacheStore<string[]>('free_games', null)

/** Shows a notification for every game which was not there the last time */
async function checkFreeGames(isSilent = false) {
  const stores = GlobalConfig.get().getSettings().freeGameNotifications
  if (!stores?.length) return
  try {
    const games = await getFreeGames()
    const seen = seenStore.get('ids')
    if (seen && !isSilent) {
      for (const { id, store, title, url } of games) {
        if (seen.includes(id) || !stores.includes(store)) continue
        notify({ title, body: i18next.t('notify.free-game') }, () => {
          void shell.openExternal(url)
        })
      }
    }
    const ids = new Set([...(seen ?? []), ...games.map(({ id }) => id)])
    seenStore.set('ids', [...ids].slice(-200))
  } catch (error) {
    logWarning(['Could not look for free games:', error], LogPrefix.Backend)
  }
}

export function initFreeGames() {
  void checkFreeGames()
  setInterval(() => void checkFreeGames(), CHECK_MS)
  // Only games which appear from now on are news
  backendEvents.on('settingChanged', ({ key }) => {
    if (key === 'freeGameNotifications') void checkFreeGames(true)
  })
}

addHandler('getFreeGames', getFreeGames)
