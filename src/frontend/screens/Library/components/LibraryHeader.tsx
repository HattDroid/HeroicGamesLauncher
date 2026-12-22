import React, {
  useContext,
  FocusEvent,
  KeyboardEvent as ReactKeyboardEvent,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useMemo
} from 'react'
import {
  Tv,
  Plus,
  LayoutGrid,
  ChevronDown,
  SlidersHorizontal,
  ArrowDownAZ,
  ArrowDownZA,
  HardDrive,
  List,
  ListFilter,
  FilterX,
  RefreshCw
} from 'lucide-react'
import Button from 'frontend/components/UI/Button'
import LibraryContext from 'frontend/screens/Library/LibraryContext'
import {
  FilterOption,
  FilterOptionList,
  FormControl
} from 'frontend/components/UI/fields'
import { PlatformsFilters, StoresFilters } from 'frontend/types'
import {
  Button,
  CountBadge,
  FilterSection,
  Icon,
  Tooltip
} from 'frontend/components/UI'
import {
  isItchioBundleGame,
  isItchioSoftwareGame
} from 'frontend/screens/Library/itchioFilters'
import { defaultStoresFilters } from 'frontend/helpers/games'
import { pressable } from 'frontend/helpers/pressable'
import { useNavigate } from 'react-router-dom'
import { GameInfo, Runner } from 'common/types'
import SearchBar from 'frontend/components/UI/SearchBar'
import { normalizeTitle } from 'frontend/helpers/library'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import classNames from 'classnames'
import { TourButton, LIBRARY_TOUR_ID } from 'frontend/components/Tour'

interface ConsoleModeButtonProps {
  'data-tour'?: string
}

export function ConsoleModeButton({
  'data-tour': dataTour
}: ConsoleModeButtonProps = {}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { showDialogModal } = useContext(ContextProvider)

  const handleClick = () => {
    showDialogModal({
      title: t('console.confirm.title', 'Enter Console Mode?'),
      message: t(
        'console.confirm.message',
        'Console Mode is a fullscreen, controller friendly interface. The sidebar and window controls will be hidden.'
      ),
      buttons: [
        {
          text: t('console.confirm.enter', 'Enter Console Mode'),
          onClick: () => navigate('/console')
        },
        {
          text: t('button.cancel', 'Cancel')
        }
      ],
      type: 'MESSAGE'
    })
  }

  return (
    <Button
      variant="secondary"
      size="md"
      icon={<Tv size={16} strokeWidth={2} aria-hidden />}
      onClick={handleClick}
      data-tour={dataTour || 'library-console-mode'}
    >
      {t('sidebar.console', 'Console Mode')}
    </Button>
  )
}

export function AddGameButton() {
  const { t } = useTranslation()
  const { handleAddGameButtonClick } = useContext(LibraryContext)

  return (
    <Button
      variant="secondary"
      size="md"
      icon={<Plus size={16} strokeWidth={2} aria-hidden />}
      onClick={handleAddGameButtonClick}
      data-tour="library-add-game"
    >
      {t('add_game', 'Add game')}
    </Button>
  )
}

type Props = {
  title?: ReactNode | string
  children: ReactNode
  className?: string
  buttonClass?: string
  dataTour?: string
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'a[href], [tabindex]:not([tabindex="-1"])'

const ROW_TOLERANCE = 8

function centerOf(element: HTMLElement) {
  const rect = element.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

function findNext(
  items: HTMLElement[],
  current: HTMLElement,
  key: string
): HTMLElement | undefined {
  const from = centerOf(current)
  const candidates = items
    .filter((item) => item !== current)
    .map((item) => {
      const to = centerOf(item)
      return { item, dx: to.x - from.x, dy: to.y - from.y }
    })

  const sameRow = (dy: number) => Math.abs(dy) <= ROW_TOLERANCE
  const inDirection = candidates.filter(({ dx, dy }) => {
    switch (key) {
      case 'ArrowDown':
        return dy > ROW_TOLERANCE
      case 'ArrowUp':
        return dy < -ROW_TOLERANCE
      case 'ArrowRight':
        return sameRow(dy) && dx > 0
      case 'ArrowLeft':
        return sameRow(dy) && dx < 0
      default:
        return false
    }
  })

  const isVertical = key === 'ArrowDown' || key === 'ArrowUp'
  const nearest = inDirection.sort((a, b) =>
    isVertical
      ? Math.abs(a.dy) - Math.abs(b.dy) || a.dx - b.dx
      : Math.abs(a.dx) - Math.abs(b.dx)
  )[0]
  if (!nearest || !isVertical) return nearest?.item

  return inDirection
    .filter(({ dy }) => Math.abs(dy - nearest.dy) <= ROW_TOLERANCE)
    .sort((a, b) => a.dx - b.dx)[0]?.item
}

export function Dropdown({
  title,
  children,
  className,
  buttonClass,
  dataTour
}: Props) {
  const [isExpanded, setIsExpanded] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  const getItems = () =>
    Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []
    ).filter((item) => item.getClientRects().length > 0)

  const close = (returnFocus: boolean) => {
    setIsExpanded(false)
    if (returnFocus) buttonRef.current?.focus()
  }

  useEffect(() => {
    if (!isExpanded) return

    const active = document.activeElement
    if (!active || active === document.body || active === buttonRef.current) {
      getItems()[0]?.focus()
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsExpanded(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const focusInside = containerRef.current?.contains(document.activeElement)
      close(!!focusInside)
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isExpanded])

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }

    if (!event.key.startsWith('Arrow')) return

    const items = getItems()
    const active = document.activeElement as HTMLElement | null
    if (!active) return

    const current =
      items.find((item) => item === active) ??
      items.find((item) => active.contains(item)) ??
      items.find((item) => item.contains(active))
    if (!current) return

    event.preventDefault()
    findNext(items, current, event.key)?.focus()
  }

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!isExpanded) return
    const next = event.relatedTarget as Node | null
    if (next && !containerRef.current?.contains(next)) {
      setIsExpanded(false)
    }
  }

  return (
    <div
      ref={containerRef}
      className={`dropdownContainer ${className || ''}`}
      onBlur={handleBlur}
    >
      <button
        ref={buttonRef}
        type="button"
        className={`dropdownButton ${buttonClass ? buttonClass : ''}`}
        data-tour={dataTour}
        aria-expanded={isExpanded}
        aria-controls={menuId}
        onClick={() => setIsExpanded((expanded) => !expanded)}
      >
        {title}
      </button>
      <div
        ref={menuRef}
        id={menuId}
        className={`dropdown ${isExpanded ? 'expanded' : 'collapsed'}`}
        onKeyDown={handleMenuKeyDown}
      >
        {children}
      </div>
    </div>
  )
}

export function CategoryFilter() {
  const {
    customCategories,
    currentCustomCategories,
    setCurrentCustomCategories
  } = useContext(ContextProvider)
  const { setShowCategories } = useContext(LibraryContext)
  const { t } = useTranslation()

  const toggleCategory = (category: string) => {
    if (currentCustomCategories.includes(category)) {
      setCurrentCustomCategories(
        currentCustomCategories.filter((cat) => cat !== category)
      )
    } else {
      setCurrentCustomCategories([...currentCustomCategories, category])
    }
  }

  const categoriesList = customCategories.listCategories()

  const selectAll = () => {
    setCurrentCustomCategories(['preset_uncategorized'].concat(categoriesList))
  }

  const categoryRow = (label: string, value?: string) => {
    const category = value || label

    return (
      <FilterOption
        key={category}
        label={label}
        checked={currentCustomCategories.includes(category)}
        onChange={() => toggleCategory(category)}
        onOnly={() => setCurrentCustomCategories([category])}
        onlyLabel={t('header.only', 'only')}
      />
    )
  }

  return (
    <Dropdown
      buttonClass="pill"
      className="categoriesFilter"
      dataTour="library-categories"
      title={
        <>
          <Icon glyph={LayoutGrid} size="md" />
          <span className="dropdownButton__label">
            {t('header.categories', 'Categories')}
          </span>
          <CountBadge
            count={currentCustomCategories.length}
            label={t('header.categories_selected', {
              count: currentCustomCategories.length,
              defaultValue_one: '{{count}} category selected',
              defaultValue_other: '{{count}} categories selected'
            })}
          />
          <Icon glyph={ChevronDown} size="sm" />
        </>
      }
    >
      <FilterSection>
        {categoriesList.length === 0 && (
          <p className="FilterSection__empty">
            {t(
              'header.no_categories',
              'No custom categories. Add categories using each game menu.'
            )}
          </p>
        )}
        <FilterOptionList>
          {categoriesList.map((category) => categoryRow(category))}
          {categoryRow(
            t('uncategorized', 'Uncategorized'),
            'preset_uncategorized'
          )}
        </FilterOptionList>
      </FilterSection>

      <div className="FilterActions">
        <Button variant="ghost" size="sm" onClick={() => selectAll()}>
          {t('header.select_all', 'Select all')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setShowCategories(true)}
        >
          {t('categories-manager.title', 'Manage categories')}
        </Button>
      </div>
    </Dropdown>
  )
}

type StoreKey = keyof StoresFilters

const isShown = ({ show = true }: { show?: boolean }) => show

export function LibraryFilters() {
  const { t } = useTranslation()
  const { platform, epic, gog, amazon, zoom, itchio, steam, humbleBundle } =
    useContext(ContextProvider)
  const {
    setShowFavourites,
    setShowHidden,
    setShowInstalledOnly,
    setShowNonAvailable,
    showFavourites,
    showHidden,
    showInstalledOnly,
    showNonAvailable,
    storesFilters,
    setStoresFilters,
    platformsFilters,
    setPlatformsFilters,
    showSupportOfflineOnly,
    setShowSupportOfflineOnly,
    showFreeOnly,
    setShowFreeOnly,
    showBundlesOnly,
    setShowBundlesOnly,
    showItchioSoftwareOnly,
    setShowItchioSoftwareOnly,
    showThirdPartyManagedOnly,
    setShowThirdPartyManagedOnly,
    showUpdatesOnly,
    setShowUpdatesOnly,
    showSteamOwnedOnly,
    setShowSteamOwnedOnly
  } = useContext(LibraryContext)

  const toggle = <T extends object>(filters: T, key: keyof T): T => ({
    ...filters,
    [key]: !filters[key]
  })

  const only = <T extends object>(filters: T, key: keyof T) =>
    Object.fromEntries(
      Object.keys(filters).map((name) => [name, name === key])
    ) as T

  const capitalize = (text: string) =>
    text.charAt(0).toLocaleUpperCase() + text.slice(1)

  const onlyLabel = t('header.only', 'only')

  type StoreDef = {
    key: StoreKey
    label: string
    show?: boolean
  }
  const stores: StoreDef[] = [
    {
      key: 'legendary',
      label: 'Epic Games',
      show: !!epic.username
    },
    { key: 'gog', label: 'GOG', show: !!gog.username },
    {
      key: 'steam',
      label: 'Steam',
      show: steam.enabled
    },
    {
      key: 'nile',
      label: 'Amazon Games',
      show: !!amazon.user_id
    },
    {
      key: 'zoom',
      label: 'ZOOM',
      show: !!(zoom.enabled && zoom.username)
    },
    {
      key: 'itchio',
      label: 'itch.io',
      show: !!itchio.username
    },
    {
      key: 'humble-bundle',
      label: 'Humble Bundle',
      show: !!humbleBundle.email
    },
    {
      key: 'sideload',
      label: t('Other', 'Other')
    }
  ]

  type PlatformDef = {
    key: keyof PlatformsFilters
    label: string
    show?: boolean
  }
  const platforms: PlatformDef[] = [
    { key: 'win', label: t('platforms.win', 'windows') },
    {
      key: 'linux',
      label: t('platforms.linux', 'linux'),
      show: platform === 'linux'
    },
    {
      key: 'mac',
      label: t('platforms.mac', 'mac'),
      show: platform === 'darwin'
    },
    {
      key: 'browser',
      label: t('platforms.browser', 'browser')
    }
  ]

  const displayOptions = [
    {
      key: 'favourites',
      label: t('header.show_favourites_only', 'Favorites only'),
      checked: showFavourites,
      set: setShowFavourites
    },
    {
      key: 'installed',
      label: t('header.show_installed_only', 'Installed only'),
      checked: showInstalledOnly,
      set: setShowInstalledOnly
    },
    {
      key: 'updates',
      label: t('header.show_updates_only', 'With updates'),
      checked: showUpdatesOnly,
      set: setShowUpdatesOnly
    },
    {
      key: 'bundles',
      label: t('header.show_bundles_only', 'From bundles'),
      checked: showBundlesOnly,
      set: setShowBundlesOnly,
      show:
        !!itchio.username &&
        (showBundlesOnly ||
          itchio.library.some((game) => isItchioBundleGame(game)))
    },
    {
      key: 'free',
      label: t('header.show_free_only', 'Free'),
      checked: showFreeOnly,
      set: setShowFreeOnly,
      show:
        !!itchio.username &&
        (showFreeOnly ||
          itchio.library.some((game) => game.itchio_status === 'free'))
    },
    {
      key: 'itchioSoftware',
      label: t('header.show_itchio_software_only', 'Itch.io Software & Assets'),
      checked: showItchioSoftwareOnly,
      set: setShowItchioSoftwareOnly,
      show:
        !!itchio.username &&
        (showItchioSoftwareOnly ||
          itchio.library.some((game) => isItchioSoftwareGame(game)))
    },
    {
      key: 'steamOwned',
      label: t('header.show_steam_owned_only', 'Steam owned only'),
      checked: showSteamOwnedOnly,
      set: setShowSteamOwnedOnly,
      show: steam.enabled
    },
    {
      key: 'offline',
      label: t('header.show_support_offline_only', 'Offline-supported'),
      checked: showSupportOfflineOnly,
      set: setShowSupportOfflineOnly
    },
    {
      key: 'thirdParty',
      label: t('header.show_third_party_managed_only', 'Third-party only'),
      checked: showThirdPartyManagedOnly,
      set: setShowThirdPartyManagedOnly
    },
    {
      key: 'hidden',
      label: t('header.hidden', 'Hidden'),
      checked: showHidden,
      set: setShowHidden
    },
    {
      key: 'nonAvailable',
      label: t('header.non_available', 'Non-available'),
      checked: showNonAvailable,
      set: setShowNonAvailable,
      defaultChecked: true
    }
  ]

  const resetFilters = () => {
    setStoresFilters({ ...defaultStoresFilters })
    setPlatformsFilters({ win: true, linux: true, mac: true, browser: true })
    displayOptions.forEach((option) => option.set(!!option.defaultChecked))
  }

  const activeFilterCount =
    stores.filter((s) => isShown(s) && !storesFilters[s.key]).length +
    platforms.filter((p) => isShown(p) && !platformsFilters[p.key]).length +
    displayOptions.filter(
      (o) => isShown(o) && o.checked !== !!o.defaultChecked
    ).length

  return (
    <Dropdown
      buttonClass="pill"
      title={
        <>
          <Icon glyph={SlidersHorizontal} size="md" />
          <span className="dropdownButton__label">
            {t('header.filters', 'Filters')}
          </span>
          <CountBadge
            count={activeFilterCount}
            label={t('header.filters_applied', {
              count: activeFilterCount,
              defaultValue_one: '{{count}} filter applied',
              defaultValue_other: '{{count}} filters applied'
            })}
          />
          <Icon glyph={ChevronDown} size="sm" />
        </>
      }
      className="libraryFilters"
      dataTour="library-filters"
    >
      <FilterSection label={t('stores', 'Stores')}>
        <FilterOptionList>
          {stores
            .filter(isShown)
            .map((s) => (
              <FilterOption
                key={s.key}
                label={s.label}
                checked={storesFilters[s.key]}
                onChange={() => setStoresFilters(toggle(storesFilters, s.key))}
                onOnly={() => setStoresFilters(only(storesFilters, s.key))}
                onlyLabel={onlyLabel}
              />
            ))}
        </FilterOptionList>
      </FilterSection>

      <FilterSection label={t('header.platforms', 'Platforms')}>
        <FilterOptionList>
          {platforms
            .filter(isShown)
            .map((p) => (
              <FilterOption
                key={p.key}
                label={capitalize(p.label)}
                checked={platformsFilters[p.key]}
                onChange={() => setPlatformsFilters(toggle(platformsFilters, p.key))}
                onOnly={() => setPlatformsFilters(only(platformsFilters, p.key))}
                onlyLabel={onlyLabel}
              />
            ))}
        </FilterOptionList>
      </FilterSection>

      <FilterSection label={t('header.display', 'Display')}>
        <FilterOptionList>
          {displayOptions
            .filter(isShown)
            .map((option) => (
              <FilterOption
                key={option.key}
                label={option.label}
                checked={option.checked}
                onChange={() => option.set(!option.checked)}
              />
            ))}
        </FilterOptionList>
      </FilterSection>

      <div className="FilterActions">
        <Button variant="ghost" size="sm" onClick={() => resetFilters()}>
          {t('header.reset', 'Reset all')}
        </Button>
      </div>
    </Dropdown>
  )
}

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

export function LibrarySearchBar() {
  const { allGames } = useContext(ContextProvider)
  const { handleSearch, filterText } = useContext(LibraryContext)
  const navigate = useNavigate()
  const { t } = useTranslation()

  // Only shown while searching, so nothing to look for without a text
  const found = useMemo(() => {
    if (!filterText) return []
    const text = normalizeTitle(fixFilter(filterText))
    return allGames
      .filter(
        (game) =>
          !game.install.is_dlc && normalizeTitle(game.title).includes(text)
      )
      .sort((g1, g2) => (g1.title < g2.title ? -1 : 1))
      .slice(0, 8)
  }, [allGames, filterText])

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

interface ActionIconsProps {
  'data-tour'?: string
}

export const ActionIcons = React.memo(function ActionIcons({
  'data-tour': dataTour
}: ActionIconsProps = {}) {
  const { t } = useTranslation()
  const { refreshLibrary, refreshing } = useContext(ContextProvider)
  const [spinning, setSpinning] = useState(false)
  const spinTimeout = useRef<ReturnType<typeof setTimeout>>()

  useEffect(
    () => () => {
      if (spinTimeout.current) clearTimeout(spinTimeout.current)
    },
    []
  )

  const handleRefresh = async () => {
    if (spinTimeout.current) clearTimeout(spinTimeout.current)
    setSpinning(true)
    const startedAt = Date.now()
    await refreshLibrary({ checkForUpdates: true })
    spinTimeout.current = setTimeout(
      () => setSpinning(false),
      Math.max(0, 700 - (Date.now() - startedAt))
    )
  }

  const {
    handleLayout,
    layout,
    sortDescending,
    setSortDescending,
    sortInstalled,
    setSortInstalled,
    showAlphabetFilter,
    onToggleAlphabetFilter
  } = useContext(LibraryContext)

  const isBusy = refreshing || spinning
  const buttons = [
    layout === 'grid'
      ? {
          tour: 'library-view-toggle',
          label: t('library.toggleLayout.list', 'Toggle to a list layout'),
          glyph: List,
          onClick: () => handleLayout('list')
        }
      : {
          tour: 'library-view-toggle',
          label: t('library.toggleLayout.grid', 'Toggle to a grid layout'),
          glyph: LayoutGrid,
          onClick: () => handleLayout('grid')
        },
    {
      tour: 'library-sort-az',
      label: sortDescending
        ? t('library.sortDescending', 'Sort descending')
        : t('library.sortAscending', 'Sort ascending'),
      glyph: sortDescending ? ArrowDownZA : ArrowDownAZ,
      onClick: () => setSortDescending(!sortDescending)
    },
    {
      tour: 'library-sort-installed',
      label: t('library.sortByStatus', 'Sort by status'),
      glyph: HardDrive,
      onClick: () => setSortInstalled(!sortInstalled),
      icon: sortInstalled
        ? { strokeWidth: 2.25, fill: 'currentColor', fillOpacity: 0.15 }
        : { fillOpacity: 0 }
    },
    {
      tour: 'library-alphabet-toggle',
      label: showAlphabetFilter
        ? t('library.hideAlphabetFilter', 'Hide alphabet filter')
        : t('library.showAlphabetFilter', 'Show alphabet filter'),
      glyph: showAlphabetFilter ? FilterX : ListFilter,
      onClick: onToggleAlphabetFilter
    },
    {
      tour: 'library-refresh',
      label: t('generic.library.refresh', 'Refresh library'),
      glyph: RefreshCw,
      onClick: handleRefresh,
      active: isBusy
    }
  ]

  return (
    <div className="ActionIcons" data-tour={dataTour}>
      <FormControl segmented small>
        {buttons.map(({ tour, label, glyph, onClick, icon, active }) => (
          <Tooltip key={tour} content={label} asChild>
            <button
              aria-label={label}
              className={classNames('FormControl__button', { active })}
              data-tour={tour}
              onClick={onClick}
            >
              <Icon
                glyph={glyph}
                className={classNames('FormControl__segmentedLucideIcon', {
                  'lucide-spin': active
                })}
                {...icon}
              />
            </button>
          </Tooltip>
        ))}
        <TourButton tourId={LIBRARY_TOUR_ID} className="library-tour-button" />
      </FormControl>
    </div>
  )
})

export function Header() {
  return (
    <>
      <div className="Header">
        <div className="Header__search">
          <LibrarySearchBar />
        </div>
        <span className="Header__filters" data-tour="library-filter-controls">
          <CategoryFilter />
          <LibraryFilters />
        </span>
      </div>
    </>
  )
}

export default React.memo(function LibraryHeader() {
  return (
    <div className="libraryHeader" data-tour="library-header">
      <div className="libraryToolbar">
        <Header />
        <ActionIcons data-tour="library-actions" />
        <div
          className="libraryToolbar__actions"
          data-tour="library-section-actions"
        >
          <ConsoleModeButton data-tour="library-console-mode" />
          <AddGameButton data-tour="library-add-game" />
        </div>
      </div>
    </div>
  )
})
