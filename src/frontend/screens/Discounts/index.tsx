import './index.scss'

import { useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem } from '@mui/material'

import type { CatalogProduct, GogDealsRegion } from 'common/types/discounts'
import { DismissibleBanner, UpdateComponent } from 'frontend/components/UI'
import SegmentedControl from 'frontend/components/UI/SegmentedControl'
import SelectField from 'frontend/components/UI/SelectField'
import ContextProvider from 'frontend/state/ContextProvider'
import DiscountFilters from './Filters'
import {
  DEFAULT_FILTERS,
  filterProducts,
  getLocaleSettings,
  getSavedChoice,
  getTab,
  GMG_CURRENCIES,
  hasActiveFilters,
  loadFilters,
  REGION_OPTIONS,
  saveFilters,
  STORE_LABELS,
  type Filters,
  type StoreTab,
  type View
} from './helpers'
import { DiscountCard, DiscountPagination } from './results'

const REGION_KEY = 'discounts.regionOverride'
const CURRENCY_KEY = 'discounts.gmgCurrencyOverride'

// An empty choice is the automatic one
function useSavedChoice(key: string, offered: readonly string[]) {
  const [choice, setChoice] = useState(() => getSavedChoice(key, offered))
  const choose = (value: string) => {
    setChoice(value)
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  }
  return [choice, choose] as const
}

interface ChoiceProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  automatic: string
  options: { code: string; label: string; currency: string }[]
}

function Choice({
  id,
  label,
  value,
  onChange,
  automatic,
  options
}: ChoiceProps) {
  const { t } = useTranslation()
  return (
    <div className="discountsScreen__region">
      <label className="discountsScreen__regionLabel" htmlFor={id}>
        {label}
      </label>
      <SelectField
        htmlId={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        extraClass="discountsScreen__regionSelect"
        displayEmpty
      >
        <MenuItem value="">
          {t('discounts.region.auto', 'Auto ({{code}})', { code: automatic })}
        </MenuItem>
        {options.map(({ code, label, currency }) => (
          <MenuItem key={code} value={code}>
            {label}
            <span className="discountsScreen__regionCurrency">{currency}</span>
          </MenuItem>
        ))}
      </SelectField>
    </div>
  )
}

export default function Discounts() {
  const { t, i18n } = useTranslation()
  const { gog } = useContext(ContextProvider)
  const isGogLoggedIn = !!gog.username
  const locale = i18n.language.replace('_', '-')

  const [region, setRegion] = useSavedChoice(
    REGION_KEY,
    REGION_OPTIONS.map((option) => option.countryCode)
  )
  const [currency, setCurrency] = useSavedChoice(CURRENCY_KEY, GMG_CURRENCIES)
  // `undefined` until it's known
  const [gogRegion, setGogRegion] = useState<GogDealsRegion | null>()

  const localeSettings = useMemo(
    () => getLocaleSettings(i18n.language, region, gogRegion),
    [i18n.language, region, gogRegion]
  )
  const gmgCurrency =
    currency ||
    GMG_CURRENCIES.find((code) => code === localeSettings.currencyCode) ||
    'USD'

  const [products, setProducts] = useState<CatalogProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [wishlist, setWishlist] = useState(new Set<string>())
  const [filters, setFilters] = useState(loadFilters)
  const [page, setPage] = useState(1)

  const updateFilters = (changed: Partial<Filters & View>) => {
    setFilters((previous) => ({ ...previous, ...changed }))
    setPage(1)
  }

  // They survive navigation and page reloads
  useEffect(() => saveFilters(filters), [filters])

  useEffect(() => {
    void window.api
      .getGogDealsRegion()
      .catch(() => null)
      .then(setGogRegion)
  }, [])

  // The toggles for the wishlist and the owned games are hidden while logged
  // out of GOG, but can still be on from an earlier session
  const hideOwned = isGogLoggedIn && filters.hideOwned
  const wishlistOnly = isGogLoggedIn && filters.wishlistOnly

  useEffect(() => {
    if (gogRegion === undefined) return
    let cancelled = false

    // A GMG or Humble feed failure must not take down the GOG deals
    const optional = async (store: string, feed: Promise<CatalogProduct[]>) =>
      feed.catch((error: unknown): CatalogProduct[] => {
        window.api.logError(
          `Failed to fetch ${store} discounts: ${String(error)}`
        )
        return []
      })

    setLoading(true)
    setFailed(false)
    Promise.all([
      window.api.getGogDiscounts(localeSettings, hideOwned),
      optional('GMG', window.api.getGmgDiscounts(gmgCurrency)),
      optional('Humble', window.api.getHumbleDiscounts())
    ])
      .then((feeds) => {
        if (cancelled) return
        setProducts(feeds.flat())
        updateFilters({ priceRange: null, releaseYearRange: null })
      })
      .catch((error: unknown) => {
        if (cancelled) return
        window.api.logError(String(error))
        setFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [gogRegion, localeSettings, gmgCurrency, hideOwned])

  // Wishlist is fetched separately and applied client-side, so toggling the
  // "Wishlist only" filter never wipes the loaded products. Without this,
  // a wishlist with no items currently on sale would empty the grid and hide
  // the filter bar, leaving the user with no way to untoggle. See issue #5588.
  useEffect(() => {
    setWishlist(new Set())
    if (!isGogLoggedIn) return
    window.api
      .getGogWishlist()
      .then((ids) => setWishlist(new Set(ids)))
      .catch((error: unknown) => window.api.logError(String(error)))
  }, [isGogLoggedIn])

  const tab = useMemo(
    () => getTab(products, filters.storeTab),
    [products, filters.storeTab]
  )
  const { storeTab, pageSize } = filters

  // A persisted tab whose store has no items would strand the grid on an
  // empty selection with the tab bar hidden
  useEffect(() => {
    if (storeTab !== 'all' && products.length && !tab.stores.includes(storeTab))
      updateFilters({ storeTab: 'all' })
  }, [storeTab, tab, products.length])

  const shown = useMemo(
    () => filterProducts(filters, tab, wishlistOnly ? wishlist : undefined),
    [filters, tab, wishlistOnly, wishlist]
  )
  const totalPages = Math.max(1, Math.ceil(shown.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const isActive = hasActiveFilters(filters, tab, isGogLoggedIn)

  const getSelector = () => {
    if (storeTab === 'humble') return null
    if (storeTab === 'gmg') {
      const names = new Intl.DisplayNames([locale], { type: 'currency' })
      return (
        <Choice
          id="discountsScreen__currencySelect"
          label={t('discounts.currency.label', 'Currency')}
          value={currency}
          onChange={setCurrency}
          automatic={gmgCurrency}
          options={GMG_CURRENCIES.map((code) => ({
            code,
            label: names.of(code === 'TRL' ? 'TRY' : code) ?? code,
            currency: code
          }))}
        />
      )
    }
    return (
      <Choice
        id="discountsScreen__regionSelect"
        label={t('discounts.region.label', 'Store region')}
        value={region}
        onChange={(value) => {
          setRegion(value)
          updateFilters(DEFAULT_FILTERS)
        }}
        automatic={`${localeSettings.countryCode} · ${localeSettings.currencyCode}`}
        options={REGION_OPTIONS.map(({ countryCode, currencyCode, label }) => ({
          code: countryCode,
          label: t(`discounts.region.countries.${countryCode}`, label),
          currency: currencyCode
        })).sort((a, b) => a.label.localeCompare(b.label, locale))}
      />
    )
  }

  const loadingMessage = (
    <UpdateComponent
      message={t('discounts.loading', 'Loading discounted games...')}
    />
  )
  const message = (text: string) => (
    <p className="discountsScreen__message">{text}</p>
  )

  const getContent = () => {
    if (failed) {
      return message(
        t(
          'discounts.error',
          'Could not load discounts. Please try again later.'
        )
      )
    }
    if (!products.length && !isActive) {
      return loading
        ? loadingMessage
        : message(
            t('discounts.empty', 'No discounted games available right now.')
          )
    }
    return (
      <div className="discountsScreen__body">
        <DiscountFilters
          filters={filters}
          onChange={updateFilters}
          onReset={isActive ? () => updateFilters(DEFAULT_FILTERS) : undefined}
          tab={tab}
          currencyCode={
            storeTab === 'gmg'
              ? gmgCurrency
              : storeTab === 'humble'
                ? 'USD'
                : localeSettings.currencyCode
          }
          isGogLoggedIn={isGogLoggedIn}
          regionSelector={getSelector()}
        />

        <div className="discountsScreen__main">
          {loading ? (
            loadingMessage
          ) : !shown.length ? (
            message(
              t('discounts.noMatches', 'No games match the current filters.')
            )
          ) : (
            <>
              <div className="discountsScreen__grid">
                {shown
                  .slice((currentPage - 1) * pageSize, currentPage * pageSize)
                  .map((product) => (
                    <DiscountCard key={product.id} product={product} />
                  ))}
              </div>
              <DiscountPagination
                page={currentPage}
                totalPages={totalPages}
                onChange={(newPage) => {
                  setPage(newPage)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              />
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="discountsScreen">
      <DismissibleBanner storageKey="deals-affiliate-banner-dismissed">
        {t(
          'discounts.affiliateBanner',
          'The links on this page are affiliate links. Buying games through them helps fund Heroic development.'
        )}
      </DismissibleBanner>
      <div className="discountsScreen__topbar">
        <h2 className="discountsScreen__header">
          {t('discounts.titleMulti', 'Deals')}
        </h2>

        {tab.stores.length > 1 && (
          <SegmentedControl
            className="discountsScreen__storeTabs"
            aria-label={t('discounts.tabs.label', 'Store')}
            value={storeTab}
            // each tab has its own scale of prices and years
            onChange={(value) =>
              updateFilters({
                storeTab: value,
                priceRange: null,
                releaseYearRange: null
              })
            }
            items={(['all', ...tab.stores] as StoreTab[]).map((value) => ({
              value,
              label:
                value === 'all'
                  ? t('discounts.tabs.all', 'All stores')
                  : STORE_LABELS[value]
            }))}
          />
        )}
      </div>

      {getContent()}
    </div>
  )
}
