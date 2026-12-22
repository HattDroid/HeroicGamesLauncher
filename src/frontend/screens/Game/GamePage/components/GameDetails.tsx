import { useTranslation } from 'react-i18next'
import { GameInfo } from 'common/types'
import { type DetailItem } from 'frontend/components/UI/DetailList'
import { hasPlaytime } from 'frontend/hooks/hasPlaytime'
import { getIntlLocale } from 'frontend/helpers'
import { useContext } from 'react'
import { DetailList } from 'frontend/components/UI'
import { getReleaseDate } from 'frontend/helpers/games'
import GameContext from '../../GameContext'

const DIVISIONS: { amount: number; unit: Intl.RelativeTimeFormatUnit }[] = [
  { amount: 60, unit: 'second' },
  { amount: 60, unit: 'minute' },
  { amount: 24, unit: 'hour' },
  { amount: 7, unit: 'day' },
  { amount: 4.34524, unit: 'week' },
  { amount: 12, unit: 'month' },
  { amount: Number.POSITIVE_INFINITY, unit: 'year' }
]

function formatRelative(date: Date, locale: string) {
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  let duration = (date.getTime() - Date.now()) / 1000

  for (const division of DIVISIONS) {
    if (Math.abs(duration) < division.amount) {
      return formatter.format(Math.round(duration), division.unit)
    }
    duration /= division.amount
  }

  return formatter.format(Math.round(duration), 'year')
}

function usePlayStats(
  gameInfo: GameInfo,
  achievementPercentage?: number
): DetailItem[] {
  const { t, i18n } = useTranslation('gamepage')
  const { totalPlayed, firstPlayed, lastPlayed } = hasPlaytime(gameInfo)
  const locale = getIntlLocale(i18n.language)

  const hours = totalPlayed ? Math.round((totalPlayed / 60) * 10) / 10 : 0
  const lastPlayedDate = lastPlayed ? new Date(lastPlayed) : null
  const firstPlayedDate = firstPlayed ? new Date(firstPlayed) : null
  const firstPlayedTitle =
    firstPlayedDate && !Number.isNaN(firstPlayedDate.getTime())
      ? `${t('game.firstPlayed', 'First played')}: ${new Intl.DateTimeFormat(
          locale,
          { dateStyle: 'medium' }
        ).format(firstPlayedDate)}`
      : undefined

  const items: DetailItem[] = [
    {
      label: t('game.totalPlayed', 'Time played'),
      value: t('game.hoursPlayedShort', '{{hours}} hours', { hours }),
      title: firstPlayedTitle
    },
    {
      label: t('game.lastPlayed', 'Last played'),
      value:
        lastPlayedDate && !Number.isNaN(lastPlayedDate.getTime())
          ? formatRelative(lastPlayedDate, locale)
          : t('game.neverPlayed', 'Never'),
      title:
        lastPlayedDate && !Number.isNaN(lastPlayedDate.getTime())
          ? new Intl.DateTimeFormat(locale, {
              dateStyle: 'medium',
              timeStyle: 'short'
            }).format(lastPlayedDate)
          : undefined
    }
  ]

  if (achievementPercentage !== undefined) {
    items.push({
      label: t('game.achievements', 'Achievements'),
      value: new Intl.NumberFormat(locale, { style: 'percent' }).format(
        achievementPercentage / 100
      )
    })
  }

  return items
}

interface GameDetailsProps {
  gameInfo: GameInfo
  showPlayStats: boolean
  achievementPercentage?: number
}

const GameDetails = ({
  gameInfo,
  showPlayStats,
  achievementPercentage
}: GameDetailsProps) => {
  const { t, i18n } = useTranslation('gamepage')
  const playStats = usePlayStats(gameInfo, achievementPercentage)
  const { gameExtraInfo, wikiInfo, is } = useContext(GameContext)

  const releaseDate = getReleaseDate(
    wikiInfo?.pcgamingwiki?.releaseDate,
    gameExtraInfo?.releaseDate,
    is,
    getIntlLocale(i18n.language)
  )
  const installPlatform = gameInfo.install.platform

  const items: DetailItem[] = []

  if (gameInfo.developer) {
    items.push({
      label: t('info.developer', 'Developer'),
      value: gameInfo.developer
    })
  }

  if (releaseDate) {
    items.push({
      label: t('label.releaseDate', 'Release date'),
      value: releaseDate
    })
  }

  if (gameInfo.is_installed && installPlatform) {
    items.push({
      label: t('info.installedPlatform', 'Installed platform'),
      value: installPlatform === 'osx' ? 'macOS' : installPlatform
    })
  }

  if (showPlayStats) {
    items.push(...playStats)
  }

  return (
    <section className="gameDetails gamePage__infoColumn">
      <h3 className="gamePage__infoTitle">
        {t('game.detailsSection', 'Details')}
      </h3>
      <DetailList layout="inline" items={items} />
    </section>
  )
}

export default GameDetails
