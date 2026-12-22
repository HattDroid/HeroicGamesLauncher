import { pressable } from 'frontend/helpers/pressable'
import { useContext, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import ContextProvider from 'frontend/state/ContextProvider'
import { GameInfo, Runner } from 'common/types'
import SearchBar from '../SearchBar'
import { useTranslation } from 'react-i18next'
import LibraryContext from 'frontend/screens/Library/LibraryContext'
import { normalizeTitle } from 'frontend/helpers/library'

function fixFilter(text: string) {
  const regex = new RegExp(/([?\\|*|+|(|)|[|]|])+/, 'g')
  return text.replaceAll(regex, '')
}

const RUNNER_TO_STORE: Partial<Record<Runner, string>> = {
  legendary: 'Epic',
  gog: 'GOG',
  nile: 'Amazon',
  zoom: 'Zoom',
  itchio: 'itch.io',
  steam: 'Steam',
  'humble-bundle': 'Humble Bundle'
}

export default function LibrarySearchBar() {
  const {
    epic,
    gog,
    sideloadedLibrary,
    amazon,
    zoom,
    itchio,
    steam,
    humbleBundle
  } = useContext(ContextProvider)
  const { handleSearch, filterText } = useContext(LibraryContext)
  const navigate = useNavigate()
  const { t } = useTranslation()

  // Only shown while searching, so nothing to look for without a text
  const found = useMemo(() => {
    if (!filterText) return []
    const text = normalizeTitle(fixFilter(filterText))
    return [
      epic.library,
      gog.library,
      sideloadedLibrary,
      amazon.library,
      zoom.library,
      itchio.library,
      steam.library,
      humbleBundle.library
    ]
      .flatMap((library) => library ?? [])
      .filter(
        (game) =>
          !game.install.is_dlc && normalizeTitle(game.title).includes(text)
      )
      .sort((g1, g2) => (g1.title < g2.title ? -1 : 1))
      .slice(0, 8)
  }, [
    amazon.library,
    epic.library,
    gog.library,
    sideloadedLibrary,
    zoom.library,
    itchio.library,
    steam.library,
    humbleBundle.library,
    filterText
  ])

  const handleClick = (game: GameInfo) => {
    handleSearch('')
    navigate(`/gamepage/${game.runner}/${game.app_name}`, {
      state: { gameInfo: game }
    })
  }

  const suggestions = found.map((game) => (
    <li
      aria-selected={false}
      {...pressable(() => handleClick(game))}
      role="option"
      key={game.app_name}
    >
      {game.overrides?.title || game.title}{' '}
      <span>({RUNNER_TO_STORE[game.runner] || game.runner})</span>
    </li>
  ))

  return (
    <div data-tour="library-search">
      <SearchBar
        suggestionsListItems={suggestions}
        onInputChanged={handleSearch}
        value={filterText}
        placeholder={t('search', 'Search for games')}
      />
    </div>
  )
}
