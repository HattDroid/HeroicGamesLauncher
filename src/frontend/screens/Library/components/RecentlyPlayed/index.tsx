import { memo, useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import type { GameInfo } from 'common/types'
import GamesList from '../GamesList'
import { SectionHeader } from 'frontend/components/UI'
import LibraryContext from '../../LibraryContext'
import { countGames } from 'frontend/helpers/library'
import { isGameHidden } from 'frontend/helpers/games'
import { configStore } from 'frontend/helpers/electronStores'

interface Props {
  onlyInstalled: boolean
  showHidden: boolean
}

export default memo(function RecentlyPlayed({
  onlyInstalled,
  showHidden
}: Props) {
  const { t } = useTranslation()
  const { allGames, hiddenGames } = useContext(ContextProvider)
  const { layout } = useContext(LibraryContext)
  const [recent, setRecent] = useState<{ names: string[]; limit: number }>({
    names: [],
    limit: 0
  })

  useEffect(() => {
    const load = async () => {
      const { maxRecentGames } = await window.api.requestAppSettings()
      setRecent({
        names: configStore.get('games.recent', []).map((game) => game.appName),
        limit: maxRecentGames
      })
    }
    void load()
    return window.api.handleRecentGamesChanged(() => void load())
  }, [])

  const recentGames = useMemo(
    () =>
      recent.names
        .map((name) => allGames.find((game) => game.app_name === name))
        .filter(
          (game): game is GameInfo =>
            !!game &&
            !game.install.is_dlc &&
            (!onlyInstalled || game.is_installed)
        )
        .slice(0, recent.limit)
        .filter((game) => showHidden || !isGameHidden(game, hiddenGames)),
    [recent, allGames, hiddenGames, onlyInstalled, showHidden]
  )

  if (!recentGames.length) {
    return null
  }

  return (
    <>
      <SectionHeader
        className="librarySectionHeader"
        title={t('Recent', 'Played recently')}
        subtitle={t('library.gamesCount', {
          count: countGames(recentGames),
          defaultValue_one: '{{count}} game',
          defaultValue_other: '{{count}} games'
        })}
      />
      <GamesList
        library={recentGames}
        layout={layout}
        isFirstLane
        onlyInstalled={onlyInstalled}
        isRecent
      />
    </>
  )
})
