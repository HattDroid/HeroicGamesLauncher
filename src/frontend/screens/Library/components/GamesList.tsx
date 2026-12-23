import React, {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import { flushSync } from 'react-dom'
import { GameInfo, canUpdateAndRepair } from 'common/types'
import cx from 'classnames'
import GameCard from './GameCard'
import { handleNonAvailableGames } from 'frontend/hooks/constants'
import ContextProvider from 'frontend/state/ContextProvider'

interface Props {
  library: GameInfo[]
  layout?: string
  isFirstLane?: boolean
  onlyInstalled?: boolean
  isRecent?: boolean
  /** Shows only the games which fit into this many rows */
  rows?: number
}

// Keeps the focused card away from the edges
const scrollCardIntoView = (ev: FocusEvent) => {
  const windowHeight = window.innerHeight
  const trgt = ev.target as HTMLElement
  const rect = trgt.getBoundingClientRect()

  if (rect.top < 100) {
    // if it's too close to the top, scroll a bit down
    document.body.scrollTo({
      top: trgt.parentElement!.offsetTop - 200,
      behavior: 'smooth'
    })
  } else if (rect.bottom > windowHeight - 100) {
    // if it's too close to the bottom, scroll a bit up
    document.body.scrollTo({
      top: trgt.parentElement!.offsetTop - windowHeight + rect.height + 150,
      behavior: 'smooth'
    })
  }
}

const GamesList = ({
  library = [],
  layout = 'grid',
  isFirstLane = false,
  onlyInstalled = false,
  isRecent = false,
  rows
}: Props): JSX.Element => {
  const {
    gameUpdates,
    allTilesInColor,
    titlesAlwaysVisible,
    activeController
  } = useContext(ContextProvider)
  const listRef = useRef<HTMLDivElement | null>(null)
  const [columns, setColumns] = useState(1)

  useLayoutEffect(() => {
    const list = listRef.current
    if (!rows || !list) return
    const measure = () =>
      setColumns(getComputedStyle(list).gridTemplateColumns.split(' ').length)
    measure()
    // Before the next frame is drawn, or a second row would flash up
    const observer = new ResizeObserver(() => flushSync(measure))
    observer.observe(list)
    return () => observer.disconnect()
  }, [rows, layout])

  // The filter for unavailable games also needs to know about the installed
  // games that are not on screen. A refresh replaces the library many times, so
  // this only depends on which games are installed.
  const installedGames = library.filter(
    (game) => game.is_installed && !game.thirdPartyManagedApp
  )
  const installedKey = installedGames
    .map(({ app_name, runner }) => `${runner}_${app_name}`)
    .sort()
    .join()
  useEffect(() => {
    if (isFirstLane) return
    for (const { app_name, runner } of installedGames) {
      void handleNonAvailableGames(app_name, runner)
    }
  }, [installedKey, isFirstLane])

  useEffect(() => {
    const list = listRef.current
    if (!list || !activeController) return
    list.addEventListener('focus', scrollCardIntoView, true)
    return () => list.removeEventListener('focus', scrollCardIntoView, true)
  }, [activeController])

  return (
    <div
      style={!library.length ? { backgroundColor: 'transparent' } : {}}
      className={cx({
        gameList: layout === 'grid',
        gameListLayout: layout === 'list',
        firstLane: isFirstLane,
        allTilesInColor,
        titlesAlwaysVisible
      })}
      ref={listRef}
    >
      {library.slice(0, rows && rows * columns).map((gameInfo, index) => {
        const { app_name, is_installed, runner, install } = gameInfo
        if (install.is_dlc || (onlyInstalled && !is_installed)) return null

        return (
          <GameCard
            key={`${runner}_${app_name}`}
            hasUpdate={
              is_installed &&
              canUpdateAndRepair(runner) &&
              gameUpdates.includes(app_name)
            }
            grid={layout === 'grid'}
            isRecent={isRecent}
            gameInfo={gameInfo}
            dataTour={index === 0 ? 'library-game-card' : undefined}
          />
        )
      })}
    </div>
  )
}

export default React.memo(GamesList)
