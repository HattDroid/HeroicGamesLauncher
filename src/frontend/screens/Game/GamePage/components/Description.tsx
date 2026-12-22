import { useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import GameContext from 'frontend/screens/Game/GameContext'

// The name cannot be `description.ts`: `Description.tsx` lives next to it and
// Windows resolves imports case-insensitively, so rollup would pick this file
// when the components barrel imports `./Description`.
export const DESCRIPTION_PREVIEW_LENGTH = 600

/**
 * Shortens a description to the preview length, cutting at a word boundary so
 * the text does not end mid word.
 */
export function truncateDescription(
  text: string,
  limit = DESCRIPTION_PREVIEW_LENGTH
): string {
  if (text.length <= limit) {
    return text
  }

  const cut = text.slice(0, limit)
  const lastSpace = cut.lastIndexOf(' ')
  const boundary = lastSpace > limit * 0.6 ? lastSpace : cut.length

  return `${cut.slice(0, boundary).trimEnd()}…`
}

const Description = () => {
  const { t } = useTranslation('gamepage')
  const { gameExtraInfo, gameInfo } = useContext(GameContext)

  const description =
    gameExtraInfo?.about?.shortDescription ||
    gameExtraInfo?.about?.description ||
    gameInfo?.description ||
    t('generic.noDescription', 'No description available')

  const isLong = description.length > DESCRIPTION_PREVIEW_LENGTH
  const [expanded, setExpanded] = useState(false)

  // A new game should always start collapsed.
  useEffect(() => setExpanded(false), [description])

  const visibleDescription = useMemo(
    () => (expanded ? description : truncateDescription(description)),
    [description, expanded]
  )

  const paragraphs = visibleDescription
    .split(/\n{2,}|\r\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)

  return (
    <section className="aboutGame" aria-label={t('game.about', 'About')}>
      <div className="summary">
        {paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      {isLong && (
        <button
          type="button"
          className="aboutGame__toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded
            ? t('game.showLess', 'Show less')
            : t('game.showMore', 'Show more')}
        </button>
      )}
    </section>
  )
}

export default Description
