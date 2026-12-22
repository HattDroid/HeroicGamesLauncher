import { useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { GameInfo } from 'common/types'
import { Carousel, StoreBadge } from 'frontend/components/UI'
import type { CarouselImage } from 'frontend/components/UI/Carousel'
import HeroicIcon from 'frontend/assets/heroic-icon.svg?react'
import { createNewWindow, getStoreName } from 'frontend/helpers'
import GameContext from '../../GameContext'

interface Props {
  gameInfo: GameInfo
}

const GameMedia = ({ gameInfo }: Props) => {
  const { t } = useTranslation('gamepage')
  const { gameExtraInfo, runner } = useContext(GameContext)

  const title = gameInfo.overrides?.title || gameInfo.title
  const screenshots = gameExtraInfo?.screenshots
  const background = gameExtraInfo?.background || gameInfo.art_background
  const cover =
    gameInfo.overrides?.art_cover || gameInfo.art_cover || gameExtraInfo?.cover
  const logo = gameInfo.art_logo
  const storeUrl = gameExtraInfo?.storeUrl || gameInfo.store_url
  const openStorePage = t('game.openStorePage', 'Open game page')

  const images = useMemo<CarouselImage[]>(() => {
    if (screenshots?.length) {
      return screenshots.map(({ full, thumbnail }, index) => ({
        src: full,
        thumbnail,
        alt: t('game.screenshotAlt', '{{title}} screenshot {{index}}', {
          title,
          index: index + 1
        })
      }))
    }

    const artwork: (Omit<CarouselImage, 'src'> & { src?: string })[] = [
      {
        alt: t('game.backgroundAlt', '{{title}} artwork', { title }),
        src: background
      },
      {
        alt: t('game.coverAlt', '{{title}} cover art', { title }),
        fit: 'contain',
        src: cover
      },
      {
        alt: t('game.logoAlt', '{{title}} logo', { title }),
        fit: 'contain',
        src: logo
      }
    ]
    return artwork.filter(
      (image, index): image is CarouselImage =>
        !!image.src &&
        artwork.findIndex(({ src }) => src === image.src) === index
    )
  }, [screenshots, background, cover, logo, title, t])

  const storeBadge = storeUrl ? (
    <button
      type="button"
      className="gamePage__storeLink"
      title={openStorePage}
      aria-label={openStorePage}
      onClick={() => createNewWindow(storeUrl)}
    >
      <StoreBadge runner={runner} />
    </button>
  ) : (
    <StoreBadge runner={runner} title={getStoreName(runner, runner)} />
  )

  return (
    <Carousel
      className="gamePage__media"
      images={images}
      label={t('game.screenshots', 'Screenshots')}
      placeholder={
        <HeroicIcon
          role="img"
          aria-label={t('game.heroicLogoAlt', 'Heroic Games Launcher logo')}
        />
      }
      badge={storeBadge}
    />
  )
}

export default GameMedia
