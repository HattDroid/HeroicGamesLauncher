import CacheStore from 'backend/cache'
import { GameScreenshot } from 'common/types'
import { logWarning, LogPrefix } from 'backend/logger'
import {
  getSteamScreenshotsByTitle
} from '../storeManagerCommon/steam_storefront'
import { apiUrl } from './electronStores'
import { ZoomUser } from './user'
import { buildScreenshots } from '../storeManagerCommon/screenshots'

const screenshotsCache = new CacheStore<GameScreenshot[]>(
  'zoom_screenshots',
  60 * 24 * 30
)

async function getZoomGallery(appName: string): Promise<GameScreenshot[]> {
  try {
    const game = await ZoomUser.makeRequest<unknown>(
      `${apiUrl}/li/game/${appName}`
    )

    return extractZoomScreenshots(game)
  } catch (error) {
    logWarning(
      [`Unable to read ZOOM screenshots for ${appName}`, error],
      LogPrefix.Zoom
    )
    return []
  }
}

/**
 * Screenshots for a ZOOM Platform game.
 *
 * ZOOM's library API does not document a gallery field, so we try the single
 * game endpoint first and fall back to the Steam storefront (most ZOOM titles
 * are re-releases with a Steam page) when it comes back empty.
 */
export async function getZoomScreenshots(
  appName: string,
  title: string
): Promise<GameScreenshot[]> {
  const cached = screenshotsCache.get(appName)
  if (cached) {
    return cached
  }

  const fromZoom = await getZoomGallery(appName)
  const screenshots =
    fromZoom.length > 0 ? fromZoom : await getSteamScreenshotsByTitle(title)

  if (screenshots.length > 0) {
    screenshotsCache.set(appName, screenshots)
  }

  return screenshots
}

const GALLERY_KEY = /screenshot|gallery|media|image/i
const EXCLUDED_KEY = /poster|cover|icon|logo|banner|thumbnail|thumb/i
const GALLERY_ITEM_KEY = /^(url|src|path|file|image|href)$/i
const IMAGE_URL = /^https:\/\/[^\s]+\.(png|jpe?g|webp|avif)(\?[^\s]*)?$/i

const MAX_DEPTH = 4

/**
 * Extracts screenshots from the ZOOM library API.
 *
 * The `/li/game/{id}` payload is not documented field by field, so instead of
 * hardcoding a shape we look for arrays of image URLs under keys that look like
 * a gallery ("screenshots", "gallery", "media", "images"), skipping the keys
 * that hold the poster/cover/logo.
 */
export function extractZoomScreenshots(payload: unknown): GameScreenshot[] {
  const urls: string[] = []

  collect(payload, '', 0, urls, false)

  return buildScreenshots(urls.map((full) => ({ full })))
}

function collect(
  value: unknown,
  key: string,
  depth: number,
  urls: string[],
  insideGallery: boolean
): void {
  if (depth > MAX_DEPTH || value === null || value === undefined) {
    return
  }

  if (typeof value === 'string') {
    const isGalleryKey =
      GALLERY_KEY.test(key) || (insideGallery && GALLERY_ITEM_KEY.test(key))
    if (isGalleryKey && !EXCLUDED_KEY.test(key) && IMAGE_URL.test(value)) {
      urls.push(value)
    }
    return
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      collect(entry, key, depth + 1, urls, insideGallery)
    }
    return
  }

  if (typeof value !== 'object') {
    return
  }

  for (const [entryKey, entryValue] of Object.entries(value)) {
    if (EXCLUDED_KEY.test(entryKey)) {
      continue
    }
    collect(
      entryValue,
      entryKey,
      depth + 1,
      urls,
      insideGallery || GALLERY_KEY.test(entryKey)
    )
  }
}
