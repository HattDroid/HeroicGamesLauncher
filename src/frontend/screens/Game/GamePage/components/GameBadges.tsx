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
          ? t('game.drm.denuvo', 'Denuvo')
          : t('game.drm.thirdParty', 'Third-party DRM'),
        hint: notice
      }
    }
    if (drm.steamDrm) {
      return {
        variant: 'warning',
        label: t('game.drm.steam', 'Steam DRM'),
        hint: t(
          'game.drm.steamHint',
          'Steam DRM wrapper detected. This game needs the Steam client.'
        )
      }
    }
    if (drm.steamworks) {
      return {
        variant: 'warning',
        label: t('game.drm.steamworks', 'Needs Steam'),
        hint: t(
          'game.drm.steamworksHint',
          'Steamworks API detected. This game may need the Steam client.'
        )
      }
    }
    if (!drm.scanned) return null
    return drm.storeChecked
      ? {
          variant: 'neutral',
          label: t('game.drm.none', 'No DRM found'),
          hint: t(
            'game.drm.noneHint',
            'No Steam DRM or third-party DRM notice found. This does not guarantee the game runs without Steam.'
          )
        }
      : {
          variant: 'neutral',
          label: t('game.drm.noSteam', 'No Steam DRM'),
          hint: t(
            'game.drm.noSteamHint',
            'No Steam DRM wrapper found. Third-party DRM was not checked.'
          )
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
