import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import LibraryContext from 'frontend/screens/Library/LibraryContext'
import { PlatformsFilters, StoresFilters } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import Dropdown from '../Dropdown'
import FilterOption, { FilterOptionList } from '../FilterOption'
import { Button, CountBadge, FilterSection, Icon } from 'frontend/components/UI'
import {
  isItchioBundleGame,
  isItchioSoftwareGame
} from 'frontend/screens/Library/itchioFilters'
import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { defaultStoresFilters } from 'frontend/helpers/games'
import './index.css'

type StoreKey = keyof StoresFilters

const isShown = ({ show = true }: { show?: boolean }) => show

export default function LibraryFilters() {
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
