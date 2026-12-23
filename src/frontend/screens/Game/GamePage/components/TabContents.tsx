import {
  Flag,
  ListChecks,
  Trophy,
  CircleCheck,
  CircleHelp,
  CircleSlash,
  TriangleAlert,
  Wine,
  type LucideIcon,
  Ban,
  ExternalLink,
  ShoppingCart,
  CloudDownload,
  HardDrive,
  Package,
  Gauge
} from 'lucide-react'
import type {
  HeroicHowLongToBeatEntry
} from 'backend/wiki_game_info/howlongtobeat/utils'
import { StatCard, type DetailItem } from 'frontend/components/UI/layout'
import { GameAchievement, GameInfo } from 'common/types'
import { useMemo, useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createNewWindow, size } from 'frontend/helpers'
import {
  DetailList,
  Panel,
  CachedImage,
  Icon,
  Button
} from 'frontend/components/UI'
import GameContext from 'frontend/screens/Game/GameContext'
import { NavLink, useNavigate } from 'react-router-dom'
import { SteamDLCInfo } from 'common/types/steam'
import ContextProvider from 'frontend/state/ContextProvider'
import useGlobalState from 'frontend/state/GlobalStateV2'
import { ScoreValue } from 'frontend/components/UI/basics'

type Props = {
  info: HeroicHowLongToBeatEntry
}

export function HowLongToBeat({ info }: Props) {
  const { t } = useTranslation('gamepage')

  if (!info) {
    return null
  }

  const { completionist, mainExtra, mainStory, gameWebLink = '' } = info
  const openWebLink = gameWebLink
    ? () => createNewWindow(gameWebLink)
    : undefined
  const hours = (value: number) => `${value} ${t('hours', 'Hours')}`

  return (
    <div className="howLongToBeat">
      <StatCard
        glyph={Flag}
        label={t('how-long-to-beat.main-story', 'Main Story')}
        value={hours(mainStory)}
        onClick={openWebLink}
      />
      <StatCard
        glyph={ListChecks}
        label={t('how-long-to-beat.main-plus-extras', 'Main + Extras')}
        value={hours(mainExtra)}
        onClick={openWebLink}
      />
      <StatCard
        glyph={Trophy}
        label={t('how-long-to-beat.completionist', 'Completionist')}
        value={hours(completionist)}
        onClick={openWebLink}
      />
    </div>
  )
}

interface AchievementsProps {
  achievements: GameAchievement[]
}

const rarityFormatter = new Intl.NumberFormat(undefined, {
  style: 'percent',
  maximumFractionDigits: 2
})

export const Achievements = ({ achievements }: AchievementsProps) => {
  const sortedAchievements = useMemo(() => {
    const unlocked = achievements
      .filter((x) => x.date_unlocked !== null)
      .sort(
        (a, b) =>
          new Date(b.date_unlocked || '').getTime() -
          new Date(a.date_unlocked || '').getTime()
      )
    const locked = achievements
      .filter((x) => x.date_unlocked === null)
      .sort((a, b) => b.rarity - a.rarity)

    return [...unlocked, ...locked]
  }, [achievements])

  return (
    <div className="achievement-container">
      {sortedAchievements.map((x: GameAchievement) => {
        const isHiddenAchievement = !x.date_unlocked && !x.visible
        return (
          <div
            className={`achievement-item ${x.date_unlocked ? 'unlocked' : 'locked'} ${isHiddenAchievement ? 'hidden-achievement' : ''}`}
            key={x.achievement_id}
          >
            <div className={`achievement-icon rarity-${x.rarity_level_slug}`}>
              <img
                src={
                  x.date_unlocked ? x.image_url_unlocked : x.image_url_locked
                }
                alt={isHiddenAchievement ? 'Hidden Achievement' : x.name}
              />
            </div>
            <div className="achievement-text">
              <span className="achievement-title">
                {isHiddenAchievement ? 'Hidden Achievement' : x.name}
              </span>
              <span className="achievement-desc">
                {isHiddenAchievement ? '' : x.description}
              </span>
              <span className="achievement-rarity">
                {x.rarity_level_description} ·{' '}
                {rarityFormatter.format(x.rarity / 100)}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

interface CompatibilityInfoProps {
  gameInfo: GameInfo
}

const STEAM_DECK_LEVELS: { glyph: LucideIcon; color: string }[] = [
  { glyph: CircleHelp, color: '#a0a5a8' },
  { glyph: CircleSlash, color: '#a0a5a8' },
  { glyph: TriangleAlert, color: '#ffc82c' },
  { glyph: CircleCheck, color: '#58be42' }
]

export const CompatibilityInfo = ({ gameInfo }: CompatibilityInfoProps) => {
  const { t } = useTranslation('gamepage')
  const { wikiInfo } = useContext(GameContext)

  const steamInfo = wikiInfo?.steamInfo

  if (!steamInfo) {
    return null
  }

  const hasSteamDeckCompat = Number.isFinite(steamInfo.steamDeckCatagory)
  const items: DetailItem[] = []

  if (steamInfo.compatibilityLevel) {
    const protonDBurl = wikiInfo?.pcgamingwiki?.steamID
      ? `https://www.protondb.com/app/${wikiInfo.pcgamingwiki.steamID}`
      : `https://www.protondb.com/search?q=${encodeURIComponent(gameInfo.title)}`

    items.push({
      glyph: Wine,
      label: t('info.protondb-compatibility-info', 'Proton Compatibility Tier'),
      value:
        steamInfo.compatibilityLevel.charAt(0).toUpperCase() +
        steamInfo.compatibilityLevel.slice(1),
      title: t('info.clickToOpen', 'Click to open'),
      onClick: () => createNewWindow(protonDBurl)
    })
  }

  if (hasSteamDeckCompat) {
    const level =
      STEAM_DECK_LEVELS[steamInfo.steamDeckCatagory ?? 3] ??
      STEAM_DECK_LEVELS[0]
    const labels = [
      t('info.steamdeck.unknown', 'Unknown'),
      t('info.steamdeck.unsupported', 'Unsupported'),
      t('info.steamdeck.playable', 'Playable'),
      t('info.steamdeck.verified', 'Verified')
    ]

    items.push({
      glyph: level.glyph,
      label: t('info.steamdeck-compatibility-info', 'SteamDeck Compatibility'),
      value: (
        <span className="steamDeckCompat" style={{ color: level.color }}>
          {labels[steamInfo.steamDeckCatagory ?? 3] ?? labels[0]}
        </span>
      )
    })
  }

  if (!items.length) {
    return null
  }

  return (
    <Panel tone="glass" className="compatibilityInfo">
      <DetailList layout="inline" items={items} />
    </Panel>
  )
}

interface DlcListProps {
  dlcs: SteamDLCInfo[]
  onChange: () => Promise<void>
}

export const DlcList = ({ dlcs, onChange }: DlcListProps) => {
  const { t } = useTranslation('gamepage')
  const navigate = useNavigate()
  const [busy, setBusy] = useState<Set<string>>(new Set())

  const dlcStorePage = (storeUrl: string) =>
    `/store-page?store-url=${encodeURIComponent(storeUrl)}`

  const onStatusClick = async (dlc: SteamDLCInfo) => {
    if (!dlc.owned) {
      navigate(dlcStorePage(dlc.storeUrl))
      return
    }
    if (busy.has(dlc.appId)) {
      return
    }
    setBusy((prev) => new Set(prev).add(dlc.appId))
    try {
      await window.api.setSteamDlcEnabled(dlc.appId, dlc.disabled)
      await onChange()
    } catch (error) {
      window.api.logError(`Failed to toggle Steam DLC: ${String(error)}`)
    } finally {
      setBusy((prev) => {
        const next = new Set(prev)
        next.delete(dlc.appId)
        return next
      })
    }
  }

  // Resolve a DLC's state to an icon
  const statusFor = (dlc: SteamDLCInfo) => {
    if (!dlc.owned) {
      return {
        className: 'notBought',
        icon: <ShoppingCart />,
        label: t('info.dlc.notBought', 'Not owned')
      }
    }
    if (dlc.disabled) {
      return {
        className: 'notInstalled',
        icon: <Ban />,
        label: t('info.dlc.disabled', 'Disabled — click to enable')
      }
    }
    return {
      className: 'installed',
      icon: <CircleCheck />,
      label: t('info.dlc.enabled', 'Enabled — click to disable')
    }
  }

  return (
    <div className="steamDlcInfo">
      <ul className="steamDlcList">
        {dlcs.map((dlc) => {
          const status = statusFor(dlc)
          return (
            <li key={dlc.appId} className="steamDlcRow">
              <CachedImage
                className="steamDlcImage"
                src={dlc.imageUrl}
                fallback={dlc.imageFallbackUrl}
              />
              <span className="steamDlcTitle">{dlc.title}</span>
              <button
                type="button"
                className={`steamDlcStatus ${status.className}`}
                onClick={() => onStatusClick(dlc)}
                disabled={busy.has(dlc.appId)}
                title={status.label}
                aria-label={status.label}
              >
                {status.icon}
              </button>
              <NavLink
                className="steamDlcStoreBtn"
                to={dlcStorePage(dlc.storeUrl)}
                title={t('button.steamStore', 'Open Steam Page')}
                aria-label={t('button.steamStore', 'Open Steam Page')}
              >
                <ExternalLink />
              </NavLink>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

interface DownloadSizeInfoProps {
  gameInfo: GameInfo
}

export const DownloadSizeInfo = ({ gameInfo }: DownloadSizeInfoProps) => {
  const { t } = useTranslation('gamepage')
  const { gameInstallInfo, runner } = useContext(GameContext)
  const { connectivity } = useContext(ContextProvider)

  if (
    connectivity.status !== 'online' ||
    gameInfo.is_installed ||
    runner === 'sideload'
  ) {
    return null
  }

  if (gameInfo.thirdPartyManagedApp) {
    return (
      <div className="downloadSizeInfo">
        <DetailList
          layout="inline"
          items={[
            {
              glyph: Package,
              label: t('info.third-party-app', 'Third-Party Manager'),
              value: gameInfo.isEAManaged
                ? 'EA app'
                : gameInfo.thirdPartyManagedApp
            }
          ]}
        />
      </div>
    )
  }

  const downloadSize = gameInstallInfo?.manifest?.download_size
  const installSize = gameInstallInfo?.manifest?.disk_size

  const items: DetailItem[] = [
    {
      glyph: CloudDownload,
      label: t('game.downloadSize', 'Download Size'),
      value: downloadSize
        ? size(Number(downloadSize))
        : `${t('game.getting-download-size', 'Geting download size')}...`
    },
    {
      glyph: HardDrive,
      label: t('game.installSize', 'Install Size'),
      value: installSize
        ? size(Number(installSize))
        : `${t('game.getting-install-size', 'Geting install size')}...`
    }
  ]

  return (
    <div className="downloadSizeInfo">
      <DetailList layout="inline" items={items} columns={2} />
    </div>
  )
}

export const HLTB = () => {
  const { t } = useTranslation('gamepage')
  const { wikiInfo } = useContext(GameContext)

  const howlongtobeat = wikiInfo?.howlongtobeat

  if (!howlongtobeat) {
    return null
  }

  return (
    <Panel tone="glass" className="hltbWrapper">
      <h3 className="extraTab__title">
        <Icon glyph={Gauge} size="sm" />
        {t('howLongToBeat', 'How Long To Beat')}
      </h3>
      <HowLongToBeat info={howlongtobeat} />
    </Panel>
  )
}

interface ReportIssueProps {
  gameInfo: GameInfo
}

export const ReportIssue = ({ gameInfo }: ReportIssueProps) => {
  const { t } = useTranslation('gamepage')
  const { openGameLogsModal } = useGlobalState.keys('openGameLogsModal')

  if (!gameInfo.is_installed || gameInfo.install.platform === 'Browser') {
    return null
  }

  return (
    <Button
      variant="ghost"
      className="reportProblem"
      onClick={() => openGameLogsModal(gameInfo)}
      icon={<Icon glyph={TriangleAlert} size="md" />}
    >
      {t('report_problem', 'Report a problem running this game')}
    </Button>
  )
}

interface ScoresProps {
  gameInfo: GameInfo
}

export const Scores = ({ gameInfo }: ScoresProps) => {
  const { t } = useTranslation('gamepage')
  const { wikiInfo, gameExtraInfo, runner, is } = useContext(GameContext)

  const pcgamingwiki = wikiInfo?.pcgamingwiki
  const applegamingwiki = wikiInfo?.applegamingwiki

  const {
    metacritic: wikiMetacritic,
    opencritic: wikiOpenCritic,
    igdb
  } = pcgamingwiki ?? {}
  // Providers resolved outside PCGamingWiki win over whatever came from its
  // wikitext, which has been unreliable since the 2026 server migration.
  const metacritic = wikiInfo?.scores?.metacritic ?? wikiMetacritic
  const opencritic = wikiInfo?.scores?.opencritic ?? wikiOpenCritic
  const metacriticScore = metacritic?.score || gameExtraInfo?.score

  const title = gameInfo.overrides?.title || gameInfo.title
  const clickToOpen = t('info.clickToOpen', 'Click to open')

  const query = encodeURIComponent(title)
  // The page of the game, or a search for it
  const row = (
    label: string,
    value: string | undefined,
    page: string | undefined,
    search: string
  ): DetailItem[] =>
    value
      ? [
          {
            label,
            value: <ScoreValue value={value} />,
            title: clickToOpen,
            onClick: () => createNewWindow(page ?? search)
          }
        ]
      : []
  const page = (site: string, id: string | undefined) =>
    id ? `https://${site}/${id}` : undefined

  const items = [
    ...row(
      'Open Critic',
      opencritic?.score,
      page('opencritic.com/game', opencritic?.urlid),
      `https://opencritic.com/search?criteria=${query}`
    ),
    ...row(
      'MetaCritic',
      metacriticScore,
      page('www.metacritic.com/game/pc', metacritic?.urlid),
      `https://www.metacritic.com/search/all/${query}/results`
    ),
    ...row(
      'IGDB',
      igdb?.score,
      page('www.igdb.com/games', igdb?.urlid),
      `https://www.igdb.com/search?type=1&q=${query}`
    ),
    ...row(
      'AppleGamingWiki',
      applegamingwiki?.crossoverRating,
      page(
        'www.codeweavers.com/compatibility/crossover',
        applegamingwiki?.crossoverLink
      ),
      `https://www.codeweavers.com/compatibility?name=${query}&search=app#results`
    )
  ]

  const notAvailable = t('info.scoreNotAvailable', 'Not available')
  const emptyItems: DetailItem[] = [
    { label: 'Open Critic', value: notAvailable },
    { label: 'MetaCritic', value: notAvailable }
  ]
  if (is.mac && runner !== 'steam') {
    emptyItems.push({ label: 'AppleGamingWiki', value: notAvailable })
  }

  return (
    <section className="gameScores gamePage__infoColumn">
      <h3 className="gamePage__infoTitle">
        {t('info.game-scores', 'Game Scores')}
      </h3>
      <DetailList layout="inline" items={items.length ? items : emptyItems} />
    </section>
  )
}
