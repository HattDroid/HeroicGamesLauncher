import CacheStore from 'backend/cache'
import { GameScreenshot } from 'common/types'
import { axiosClient } from 'backend/utils'
import { logWarning, LogPrefix } from 'backend/logger'
import { buildScreenshots } from '../storeManagerCommon/screenshots'

// itch.io has no public endpoint that exposes a game's gallery, so we read the
// screenshots from the game page itself. Pages are cached for a month because
// the gallery only changes when the developer uploads new images.
const screenshotsCache = new CacheStore<GameScreenshot[]>(
  'itchio_screenshots',
  60 * 24 * 30
)

export async function getItchioScreenshots(
  storeUrl?: string
): Promise<GameScreenshot[]> {
  if (!storeUrl) {
    return []
  }

  const cached = screenshotsCache.get(storeUrl)
  if (cached) {
    return cached
  }

  try {
    const { data } = await axiosClient.get<string>(storeUrl, {
      responseType: 'text',
      headers: { Accept: 'text/html' }
    })

    const screenshots =
      typeof data === 'string' ? extractItchioScreenshots(data) : []

    screenshotsCache.set(storeUrl, screenshots)
    return screenshots
  } catch (error) {
    // Not cached on purpose: a transient failure should be retried next time
    // the game page is opened.
    logWarning(
      [`Unable to read itch.io screenshots from ${storeUrl}`, error],
      LogPrefix.Itchio
    )
    return []
  }
}

const THUMBNAIL_FORMAT = '347x500'
const ORIGINAL_FORMAT = 'original'

/**
 * Extracts the gallery of an itch.io game page.
 *
 * The page renders the gallery as a `screenshot_list` block whose anchors point
 * at the full size image:
 *
 * ```html
 * <div class="screenshot_list">
 *   <a href="https://img.itch.zone/.../original/abc.png">
 *     <img src="https://img.itch.zone/.../347x500/abc.png">
 *   </a>
 * </div>
 * ```
 */
export function extractItchioScreenshots(html: string): GameScreenshot[] {
  const block = /<div class="screenshot_list"[^>]*>([\s\S]*?)<\/div>/.exec(
    html
  )?.[1]

  if (!block) {
    return []
  }

  const candidates = [...block.matchAll(/<a[^>]*\shref="([^"]+)"/g)].map(
    (match) => {
      const full = decodeHtmlEntities(match[1])
      return { full, thumbnail: toThumbnail(full) }
    }
  )

  return buildScreenshots(candidates)
}

function toThumbnail(full: string): string | undefined {
  if (!full.includes(`/${ORIGINAL_FORMAT}/`)) {
    return undefined
  }

  return full.replace(`/${ORIGINAL_FORMAT}/`, `/${THUMBNAIL_FORMAT}/`)
}

function decodeHtmlEntities(value: string): string {
  return value.replaceAll('&amp;', '&').replaceAll('&#39;', "'")
}
