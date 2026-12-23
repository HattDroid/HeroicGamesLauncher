import type { GameScoreInfo, GameScores } from 'common/types'
import { axiosClient } from 'backend/utils'
import CacheStore from 'backend/cache'
import { logWarning, LogPrefix } from 'backend/logger'
import { normalizeTitle, pickBestTitleMatch } from 'backend/utils/text'
import { withTimeout } from 'backend/utils/with_timeout'

const EMPTY_SCORE: GameScoreInfo = { score: '', urlid: '' }

const METACRITIC_URL = 'https://backend.metacritic.com'
// mcoTypeId=13 is Metacritic's id for games.
const GAMES_TYPE_ID = 13

type MetacriticSearchItem = {
  title?: string
  slug?: string
  criticScoreSummary?: { score?: number | null }
}

type MetacriticSearchResponse = { data?: { items?: MetacriticSearchItem[] } }

// Scores change rarely, so a month of cache is safe and keeps the number of
// requests to a minimum.
const metacriticCache = new CacheStore<GameScoreInfo>(
  'metacritic_scores',
  60 * 24 * 30
)
// Games without a Metacritic page would otherwise be looked up on every game
// page open, since there is no score to cache.
const metacriticMisses = new CacheStore<true>('metacritic_misses', 60 * 24)

export function parseMetacriticScore(
  items: MetacriticSearchItem[],
  title: string
): GameScoreInfo {
  const candidates = items
    .filter(
      (item): item is MetacriticSearchItem & { title: string } =>
        typeof item.title === 'string'
    )
    .map((item) => ({ ...item, name: item.title }))

  const match = pickBestTitleMatch(candidates, title)
  const score = match?.criticScoreSummary?.score

  if (typeof score !== 'number') {
    return EMPTY_SCORE
  }

  return {
    score: String(score),
    urlid: match?.slug ?? ''
  }
}

/**
 * Metacritic score for a game, read from the JSON API that powers
 * metacritic.com itself.
 *
 * The endpoint is not documented and has no key, so treat it as best effort:
 * it is cached for a month and any failure simply yields an empty score.
 */
async function getMetacriticScore(
  title: string
): Promise<GameScoreInfo> {
  if (!title.trim()) {
    return EMPTY_SCORE
  }

  const cached = metacriticCache.get(title)
  if (cached) {
    return cached
  }

  if (metacriticMisses.get(title)) {
    return EMPTY_SCORE
  }

  try {
    const { data } = await axiosClient.get<MetacriticSearchResponse>(
      `${METACRITIC_URL}/finder/metacritic/search/${encodeURIComponent(title)}/web`,
      { params: { mcoTypeId: GAMES_TYPE_ID } }
    )

    const result = parseMetacriticScore(data?.data?.items ?? [], title)

    if (result.score) {
      metacriticCache.set(title, result)
    } else {
      metacriticMisses.set(title, true)
    }

    return result
  } catch (error) {
    logWarning(
      [`Unable to read the Metacritic score for ${title}`, error],
      LogPrefix.ExtraGameInfo
    )
    return EMPTY_SCORE
  }
}

const OPENCRITIC_URL = 'https://opencritic.com'
const SITEMAP_URLS = [1, 2, 3, 4, 5].map(
  (page) => `${OPENCRITIC_URL}/sitemap_games_${page}.xml`
)

/** slug -> game id, built from the public sitemaps. */
type OpenCriticIndex = Record<string, number>

const indexCache = new CacheStore<OpenCriticIndex>(
  'opencritic_index',
  60 * 24 * 7
)
const opencriticCache = new CacheStore<GameScoreInfo>(
  'opencritic_scores',
  60 * 24 * 7
)

let indexBuild: Promise<void> | null = null

/**
 * OpenCritic builds its slugs by dropping apostrophes instead of replacing them
 * with a space, so `Baldur's Gate 3` is `baldurs-gate-3`. Normalizing first
 * would produce `baldur-s-gate-3` and the lookup would miss.
 */
export function slugForTitle(title: string): string {
  const withoutApostrophes = title.replaceAll(/['‘’ʼ`´]/g, '')

  return normalizeTitle(withoutApostrophes).replaceAll(' ', '-')
}

/**
 * Reads a `sitemap_games_N.xml` payload into `slug -> id`.
 *
 * Each game has three entries (`/game/{id}/{slug}`, `.../media` and
 * `.../reviews`); only the game page is kept.
 */
export function parseSitemapIndex(xml: string): OpenCriticIndex {
  const index: OpenCriticIndex = {}

  for (const match of xml.matchAll(
    /<loc>https:\/\/opencritic\.com\/game\/(\d+)\/([^<]+)<\/loc>/g
  )) {
    const [, id, rawSlug] = match
    if (/\/(media|reviews)$/.test(rawSlug)) {
      continue
    }
    index[rawSlug] = Number(id)
  }

  return index
}

export function parseOpenCriticScore(
  html: string,
  id: number,
  slug: string
): GameScoreInfo {
  const score =
    /<div[^>]*class="inner-orb"[^>]*>\s*(\d{1,3})\s*<\/div>[\s\S]{0,600}?Top Critic Average/.exec(
      html
    )?.[1]

  if (!score) {
    return EMPTY_SCORE
  }

  return { score, urlid: `${id}/${slug}` }
}

/**
 * OpenCritic's API is behind RapidAPI since 2026, so there is no keyless way to
 * search for a game id. The sitemaps list every game as `/game/{id}/{slug}` and
 * are public, so we index them once a week and look the slug up locally.
 */
async function buildIndex(): Promise<void> {
  const index: OpenCriticIndex = {}

  for (const url of SITEMAP_URLS) {
    const { data } = await axiosClient.get<string>(url, {
      responseType: 'text'
    })

    Object.assign(index, parseSitemapIndex(String(data)))
  }

  if (Object.keys(index).length > 0) {
    indexCache.set('index', index)
  }
}

function ensureIndex(): void {
  if (indexBuild) {
    return
  }

  indexBuild = buildIndex()
    .catch((error) => {
      logWarning(
        ['Unable to build the OpenCritic index', error],
        LogPrefix.ExtraGameInfo
      )
    })
    .finally(() => {
      indexBuild = null
    })
}

/**
 * OpenCritic score for a game.
 *
 * The index takes a while to build on a cold cache, so the first lookup kicks
 * it off in the background and reports "no score" instead of stalling the game
 * page. The next lookup (the scores are not cached together with the wiki info)
 * finds the game.
 */
async function getOpenCriticScore(
  title: string
): Promise<GameScoreInfo> {
  if (!title.trim()) {
    return EMPTY_SCORE
  }

  const cached = opencriticCache.get(title)
  if (cached) {
    return cached
  }

  const index = indexCache.get('index')
  if (!index) {
    ensureIndex()
    return EMPTY_SCORE
  }

  const slug = slugForTitle(title)
  const id = index[slug]
  if (!id) {
    return EMPTY_SCORE
  }

  try {
    // The id alone is not enough: /game/{id} returns 404, the slug is required.
    const { data } = await axiosClient.get<string>(
      `${OPENCRITIC_URL}/game/${id}/${slug}`,
      { responseType: 'text', headers: { Accept: 'text/html' } }
    )

    const result = parseOpenCriticScore(String(data), id, slug)

    if (result.score) {
      opencriticCache.set(title, result)
    }

    return result
  } catch (error) {
    logWarning(
      [`Unable to read the OpenCritic score for ${title}`, error],
      LogPrefix.ExtraGameInfo
    )
    return EMPTY_SCORE
  }
}

// One slow provider must not hold back the other one (nor the game page).
const PROVIDER_TIMEOUT_MS = 8000

/**
 * Critic scores for a game, resolved outside PCGamingWiki.
 *
 * Each provider caches its own result, so opening the same game page again is
 * free. Scores are deliberately not stored together with the wiki info: that
 * cache lives for 30 days and would freeze an empty result from before the
 * providers had a chance to run.
 */
export async function getGameScores(title: string): Promise<GameScores> {
  const [metacritic, opencritic] = await Promise.all([
    withTimeout(getMetacriticScore(title), PROVIDER_TIMEOUT_MS, EMPTY_SCORE),
    withTimeout(getOpenCriticScore(title), PROVIDER_TIMEOUT_MS, EMPTY_SCORE)
  ])

  return {
    ...(metacritic.score ? { metacritic } : {}),
    ...(opencritic.score ? { opencritic } : {})
  }
}
