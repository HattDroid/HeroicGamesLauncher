import { getIntlLocale } from 'frontend/helpers/games'
import {
  CircleStop,
  Download,
  FolderOpen,
  RefreshCw,
  Trash2,
  type LucideIcon
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { create } from 'zustand'
import type { WineManagerStatus, WineVersionInfo } from 'common/types'
import { Button, Icon, ProgressBar, Tooltip } from 'frontend/components/UI'
import { size } from 'frontend/helpers'

export function formatReleaseDate(date: string, locale: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return date

  const [, year, month, day] = match
  const safeLocale = getIntlLocale(locale)

  return new Date(
    Number(year),
    Number(month) - 1,
    Number(day)
  ).toLocaleDateString(safeLocale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  })
}

const useDownloads = create<
  // FIXME: Enable noUncheckedIndexedAccess in tsconfig to remove this `undefined`
  Record<string, WineManagerStatus | undefined>
>(() => ({}))

window.api.handleProgressOfWineManager((_e, version, progress) => {
  useDownloads.setState({ [version]: progress })
})

// The download of a version, while there is one
function useDownload(version: string) {
  const state = useDownloads((downloads) => downloads[version])
  return state?.status === 'downloading' || state?.status === 'unzipping'
    ? state
    : undefined
}

export function VersionActions({ wineVersion }: { wineVersion: WineVersionInfo }) {
  const { t } = useTranslation()
  const { version, isInstalled, hasUpdate, installDir } = wineVersion
  const isBusy = !!useDownload(version)

  const button = (
    label: string,
    glyph: LucideIcon,
    variant: 'ghost' | 'secondary' | 'dangerSubtle',
    onClick: () => unknown
  ) => (
    <Tooltip content={label}>
      <Button
        variant={variant}
        size="sm"
        aria-label={label}
        onClick={() => void onClick()}
        icon={<Icon glyph={glyph} size="md" />}
      />
    </Tooltip>
  )
  const install = async () => window.api.installWineVersion(wineVersion)

  return (
    <div className="WineVersionActions">
      {isBusy ? (
        button(t('generic.abort', 'Abort'), CircleStop, 'dangerSubtle', () =>
          window.api.abort(version)
        )
      ) : !isInstalled ? (
        button(t('generic.install', 'Install'), Download, 'secondary', install)
      ) : (
        <>
          {button(
            t('wine.manager.open_folder', 'Open folder'),
            FolderOpen,
            'ghost',
            () => installDir && window.api.showItemInFolder(installDir)
          )}
          {hasUpdate &&
            button(
              t('wine.manager.update', 'Update'),
              RefreshCw,
              'secondary',
              install
            )}
          {button(
            t('generic.uninstall', 'Uninstall'),
            Trash2,
            'dangerSubtle',
            () => window.api.removeWineVersion(wineVersion)
          )}
        </>
      )}
    </div>
  )
}

export function VersionSize({
  version,
  downsize,
  disksize,
  isInstalled
}: WineVersionInfo) {
  const { t } = useTranslation()
  const download = useDownload(version)

  if (!download) {
    return (
      <span className="WineVersionSize__value">
        {size(isInstalled ? disksize : downsize)}
      </span>
    )
  }

  const percentage = 'percentage' in download ? download.percentage : undefined
  return (
    <div className="WineVersionSize">
      <span className="WineVersionSize__label">
        {percentage === undefined
          ? t('wine.manager.unzipping', 'Unzipping')
          : `${percentage.toFixed(1)}%`}
      </span>
      <ProgressBar value={percentage} label={version} />
    </div>
  )
}
