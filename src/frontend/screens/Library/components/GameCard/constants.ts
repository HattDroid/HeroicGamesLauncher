import { Runner } from 'common/types'
import fallbackImage from 'frontend/assets/fallback_card.jpg'

export function getImageFormatting(cover: string, runner: Runner) {
  if (!cover || cover === 'fallback') return fallbackImage
  return runner === 'legendary' ? `${cover}?h=400&resize=1&w=300` : cover
}
