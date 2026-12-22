import {
  ArrowDownAZ,
  ArrowDownZA,
  HardDrive,
  LayoutGrid,
  List,
  ListFilter,
  FilterX,
  RefreshCw
} from 'lucide-react'

import React, { useContext, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import FormControl from '../FormControl'
import Icon from '../Icon'
import Tooltip from '../Tooltip'
import './index.css'
import classNames from 'classnames'
import LibraryContext from 'frontend/screens/Library/LibraryContext'
import TourButton from 'frontend/components/Tour/TourButton'
import { LIBRARY_TOUR_ID } from 'frontend/screens/Library/components/LibraryTour'

interface ActionIconsProps {
  'data-tour'?: string
}

export default React.memo(function ActionIcons({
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
