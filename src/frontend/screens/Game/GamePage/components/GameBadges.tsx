import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ExtraInfo, GameInfo, Runner } from 'common/types'
import { Badge } from 'frontend/components/UI'

interface Props {
  gameInfo: GameInfo
  genres: string[]
  runner: Runner
  extraInfo?: ExtraInfo | null
}

const PLATFORM_LABELS: Record<string, string> = {
  Windows: 'Windows',
  windows: 'Windows',
  Win32: 'Windows',
  Mac: 'macOS',
  osx: 'macOS',
  Linux: 'Linux',
  linux: 'Linux',
  Browser: 'Browser'
}

const GameBadges = ({ gameInfo, genres, runner, extraInfo }: Props) => {
  const { t } = useTranslation()
  const platforms = gameInfo.install.platform
    ? [gameInfo.install.platform]
    : gameInfo.availablePlatforms?.length
      ? gameInfo.availablePlatforms
      : ['Windows']
  const platformLabels = Array.from(
    new Set(platforms.map((platform) => PLATFORM_LABELS[platform] ?? platform))
  )
  const visibleGenres = genres.filter((genre) => genre.trim() !== '')

  const getDrm = (): {
    variant: 'error' | 'warning' | 'neutral'
    label: string
    hint: string
  } | null => {
    const drm = runner === 'steam' && extraInfo?.steamDrm
    if (!drm) return null

    const notice = drm.notice?.trim()
    if (notice) {
      return {
        variant: 'error',
        label: /denuvo/i.test(notice)
          ? t('game.drm.denuvo')
          : t('game.drm.thirdParty'),
        hint: notice
      }
    }
    if (drm.steamDrm) {
      return {
        variant: 'warning',
        label: t('game.drm.steam'),
        hint: t('game.drm.steamHint')
      }
    }
    if (drm.steamworks) {
      return {
        variant: 'warning',
        label: t('game.drm.steamworks'),
        hint: t('game.drm.steamworksHint')
      }
    }
    if (!drm.scanned) return null
    return drm.storeChecked
      ? {
          variant: 'neutral',
          label: t('game.drm.none'),
          hint: t('game.drm.noneHint')
        }
      : {
          variant: 'neutral',
          label: t('game.drm.noSteam'),
          hint: t('game.drm.noSteamHint')
        }
  }
  const drm = getDrm()

  return (
    <div className="gamePage__badges">
      {platformLabels.map((platformLabel) => (
        <Badge key={platformLabel} variant="strong">
          {platformLabel}
        </Badge>
      ))}
      {drm && (
        <Badge
          variant={drm.variant}
          glyph={drm.variant === 'neutral' ? ShieldCheck : ShieldAlert}
          title={drm.hint}
          ariaLabel={`${drm.label}. ${drm.hint}`}
        >
          {drm.label}
        </Badge>
      )}
      {visibleGenres.map((genre) => (
        <Badge key={genre} variant="neutral">
          {genre}
        </Badge>
      ))}
    </div>
  )
}

export default GameBadges
