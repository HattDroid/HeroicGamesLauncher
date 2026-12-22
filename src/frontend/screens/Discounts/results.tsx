import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CachedImage } from 'frontend/components/UI'
import fallBackImage from 'frontend/assets/heroic_card.jpg'
import GOGLogo from 'frontend/assets/gog-logo.svg?react'
import GMGLogo from 'frontend/assets/gmg-logo.svg?react'
import HumbleLogo from 'frontend/assets/humble-logo.svg?react'
import type { CatalogProduct } from 'common/types/discounts'
import {
  getStoreLink,
  normalizeRating,
  parseDiscountPercent
} from './helpers'

export function DiscountCard({ product }: { product: CatalogProduct }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const cover =
    product.coverVertical || product.coverHorizontal || fallBackImage
  const discountPercent = parseDiscountPercent(product.price.discount)
  const rating = normalizeRating(product.reviewsRating)
  const store = product.store ?? 'gog'
  // Humble ships only landscape store art; render it in a wide box so it isn't
  // cropped to a portrait crop. (GOG and GMG provide portrait covers.)
  const landscape = store === 'humble'
  const isExternalKey = store === 'gmg' || store === 'humble'
  const drm = isExternalKey ? product.features?.[0]?.name : undefined

  const handleClick = () => {
    const target = getStoreLink(product)
    if (isExternalKey) {
      window.api.openExternalUrl(target)
      return
    }
    navigate(`/store-page?store-url=${encodeURIComponent(target)}`)
  }

  const storeBadgeTitle = (): string => {
    if (store === 'gmg') {
      return drm
        ? t(
            'discounts.storeBadge.gmgDrmHint',
            'Green Man Gaming — {{drm}} key, redeemed outside Zero',
            { drm }
          )
        : t(
            'discounts.storeBadge.gmgHint',
            'Green Man Gaming — key for an external store, not installable through Zero'
          )
    }
    if (store === 'humble') {
      return t(
        'discounts.storeBadge.humbleHint',
        'Humble Bundle — key for an external store, not installable through Zero'
      )
    }
    return 'GOG'
  }

  const StoreLogo =
    store === 'gmg' ? GMGLogo : store === 'humble' ? HumbleLogo : GOGLogo

  return (
    <button
      type="button"
      className={`discountCard${landscape ? ' discountCard--landscape' : ''}`}
      onClick={handleClick}
      title={product.title}
    >
      {rating > 0 && (
        <span
          className="discountCard__score"
          aria-label={t(
            'discounts.aria.rating',
            'Rating {{rating}} out of 10',
            {
              rating: rating.toFixed(1)
            }
          )}
        >
          <span className="discountCard__scoreStar" aria-hidden="true">
            ★
          </span>
          {rating.toFixed(1)}
        </span>
      )}
      {discountPercent > 0 && (
        <span className="discountCard__badge">-{discountPercent}%</span>
      )}
      <div className="discountCard__cover">
        <CachedImage
          className="discountCard__image"
          src={cover}
          fallback={fallBackImage}
          alt={product.title}
        />
        <span className="discountCard__storeIcon" title={storeBadgeTitle()}>
          <StoreLogo />
        </span>
      </div>
      <div className="discountCard__info">
        <span className="discountCard__title">{product.title}</span>
        <div className="discountCard__priceRow">
          <span className="discountCard__basePrice">{product.price.base}</span>
          <span className="discountCard__finalPrice">
            {product.price.final}
          </span>
        </div>
      </div>
    </button>
  )
}

const buildPageList = (page: number, totalPages: number): (number | '…')[] => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }
  const pages: (number | '…')[] = [1]
  const start = Math.max(2, page - 1)
  const end = Math.min(totalPages - 1, page + 1)
  if (start > 2) pages.push('…')
  for (let i = start; i <= end; i++) pages.push(i)
  if (end < totalPages - 1) pages.push('…')
  pages.push(totalPages)
  return pages
}

interface PaginationProps {
  page: number
  totalPages: number
  onChange: (page: number) => void
}

export function DiscountPagination({
  page,
  totalPages,
  onChange
}: PaginationProps) {
  const { t } = useTranslation()
  if (totalPages <= 1) return null

  const pages = buildPageList(page, totalPages)

  return (
    <nav
      className="discountPagination"
      aria-label={t('discounts.aria.pagination', 'Pagination')}
    >
      <button
        type="button"
        className="discountPagination__btn"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        {t('discounts.pagination.prev', 'Previous')}
      </button>
      <ul className="discountPagination__list">
        {pages.map((p, i) =>
          p === '…' ? (
            <li
              key={`ellipsis-${i}`}
              className="discountPagination__ellipsis"
              aria-hidden="true"
            >
              …
            </li>
          ) : (
            <li key={p}>
              <button
                type="button"
                className={`discountPagination__page${
                  p === page ? ' discountPagination__page--active' : ''
                }`}
                onClick={() => onChange(p)}
                aria-current={p === page ? 'page' : undefined}
              >
                {p}
              </button>
            </li>
          )
        )}
      </ul>
      <button
        type="button"
        className="discountPagination__btn"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        {t('next', 'Next')}
      </button>
    </nav>
  )
}
