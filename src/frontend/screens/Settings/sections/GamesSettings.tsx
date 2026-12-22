import './index.scss'
import {
  AureliaLinuxRuntime,
  CrossoverBottle,
  HdrMode,
  ProtonNvapi,
  SteamRuntime,
  UmuGameId,
  WinePrefix
} from '../components/wine'
import {
  AlternativeExe,
  LaunchOptionSelector,
  LauncherArgs,
  PreferedLanguage,
  Scripts,
  WrappersTable
} from '../components/launch'
import {
  AdvertiseAvxForRosetta,
  AutoDXVK,
  AutoDXVKNVAPI,
  AutoVKD3D,
  BattlEyeRuntime,
  DisableNTSync,
  DisableProtonFixes,
  DisableUMU,
  DlssUpgrade,
  EacRuntime,
  EnableDXVKFpsLimit,
  EnableEsync,
  EnableFSR,
  EnableFsync,
  EnableMsync,
  EnableWineWayland,
  EnableWoW64,
  Fsr4Upgrade,
  GameMode,
  IgnoreGameUpdates,
  Mangohud,
  NvidiaPrime,
  OfflineMode,
  PreferSystemLibs,
  ShowFPS,
  UseOptiScaler,
  VerboseLogs
} from '../components/toggles'
import Tools from '../components/Tools'
import Gamescope from '../components/Gamescope'
import WineVersionSelector from '../components/WineVersionSelector'
import SteamLaunchTarget from '../components/SteamLaunchTarget'
import EnvVariablesTable from '../components/EnvVariablesTable'

import { useContext, useEffect, useState } from 'react'

import { useTranslation } from 'react-i18next'
import { Alert, SettingsCard, TabPanel, Tabs } from 'frontend/components/UI'
import type { TabItem } from 'frontend/components/UI/Tabs'
import {
  FlaskConical,
  Gamepad2,
  Gauge,
  Globe,
  MonitorCog,
  Save,
  ScrollText,
  ShieldAlert,
  SlidersHorizontal,
  TerminalSquare,
  Wine as WineIcon
} from 'lucide-react'
import ContextProvider from 'frontend/state/ContextProvider'
import SettingsContext from '../SettingsContext'
import useSetting from 'frontend/hooks/useSetting'
import { useSteamLaunchTargets } from 'frontend/hooks/useSteamLaunchTargets'
import { defaultWineVersion } from '../util'
import SyncSaves from './SyncSaves'
import FooterInfo from './FooterInfo'
import { GameInfo } from 'common/types'
import { focusFirstSettingsControl } from 'frontend/helpers/settingsFocus'

function getStartingTab(platform: string, gameInfo?: GameInfo | null): string {
  if (platform === 'win32') return 'advanced'
  if (
    !gameInfo ||
    ['Win32', 'Windows', 'windows'].includes(gameInfo.install.platform || '')
  ) {
    return 'wine'
  }
  return platform === 'darwin' ? 'advanced' : 'other'
}

interface Props {
  // Overrides the remembered tab
  initialTab?: string
}

export default function GamesSettings({ initialTab }: Props = {}) {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const { isDefault, appName, gameInfo } = useContext(SettingsContext)
  const [wineVersion] = useSetting('wineVersion', defaultWineVersion)
  const [disableUMU] = useSetting('disableUMU', false)
  const [nativeFromApi, setIsNative] = useState(false)

  useEffect(() => {
    if (!document.body.classList.contains('gamepad-active')) return

    const frame = requestAnimationFrame(() => focusFirstSettingsControl())
    return () => cancelAnimationFrame(frame)
  }, [])
  const isLinux = platform === 'linux'
  const isWin = platform === 'win32'
  const isMac = platform === 'darwin'
  const steamTargets = useSteamLaunchTargets(
    appName,
    gameInfo,
    isLinux || isMac
  )
  // Windows Steam games run through Wine on macOS, not through Aurelia
  const isMacWindowsSteam =
    gameInfo?.runner === 'steam' &&
    isMac &&
    gameInfo?.install?.platform === 'windows'
  // Steam: follows the chosen game version
  const steamPlatform = steamTargets.platform
  const isNative =
    isMac && gameInfo?.runner === 'steam'
      ? !isMacWindowsSteam
      : steamPlatform
        ? steamPlatform === 'linux'
        : nativeFromApi
  // Hide card when both rows hide
  const showSteamCard =
    gameInfo?.runner === 'steam' &&
    !isDefault &&
    (isLinux || (isMac && steamTargets.targets.length > 1))
  const isCrossover = wineVersion?.type === 'crossover'
  const showCloudSavesTab =
    gameInfo?.runner === 'gog' ||
    gameInfo?.runner === 'legendary' ||
    (gameInfo?.runner === 'steam' &&
      gameInfo.is_installed &&
      !isMacWindowsSteam)
  const isBrowserGame = gameInfo?.install.platform === 'Browser'
  const isSideloaded = gameInfo?.runner === 'sideload'
  // Aurelia's Proton handles these itself
  const isAureliaProton = isLinux && gameInfo?.runner === 'steam'
  // Steam uses Modify installation instead
  const showPreferredLanguage = !isSideloaded && gameInfo?.runner !== 'steam'

  const showWineTab = !isWin && !isNative && !isBrowserGame
  const showOtherTab = isLinux || (isMac && !isNative)

  const localStorageKey = gameInfo
    ? `${gameInfo.app_name}-setting_tab`
    : 'default'
  const latestTabIndex =
    initialTab ||
    localStorage.getItem(localStorageKey) ||
    getStartingTab(platform, gameInfo)
  const [value, setValue] = useState(latestTabIndex)

  const handleChange = (newValue: string) => {
    setValue(newValue)
    // Store the latest used tab index for the current game
    localStorage.setItem(localStorageKey, newValue.toString())
  }

  useEffect(() => {
    if (!initialTab) return
    setValue(initialTab)
  }, [initialTab])

  useEffect(() => {
    if (!gameInfo) return
    void window.api
      .isNative({ appName: gameInfo.app_name, runner: gameInfo.runner })
      .then(setIsNative)
  }, [gameInfo])

  const tabs: (TabItem<string> & { show?: boolean })[] = [
    {
      value: 'wine',
      label: t('settings.section.wineVersion', 'Wine'),
      show: showWineTab
    },
    {
      value: 'other',
      label: t('settings.navbar.other', 'Other'),
      show: showOtherTab
    },
    { value: 'advanced', label: t('settings.navbar.advanced', 'Advanced') },
    {
      value: 'saves',
      label: t('settings.navbar.sync', 'Cloud saves sync'),
      show: showCloudSavesTab
    },
    {
      value: 'gamescope',
      label: t('settings.navbar.gamescope', 'Gamescope'),
      show: isLinux
    },
    {
      value: 'legacy',
      label: t('settings.navbar.legacy', 'Legacy'),
      show: isLinux && !isNative
    }
  ]
  const settingsTabs = tabs.filter(({ show = true }) => show)
  const activeTab = settingsTabs.some((tab) => tab.value === value)
    ? value
    : settingsTabs[0].value

  return (
    <>
      <Tabs
        items={settingsTabs}
        value={activeTab}
        onChange={handleChange}
        aria-label={t('settings.navbar.tabs', 'Settings sections')}
        className="settingsTabs"
        idPrefix="settings-games"
        activation="manual"
        gamepadNavigation
      />

      {isDefault && (
        <Alert variant="warning">
          {t(
            'settings.default_hint',
            'Changes in this section only apply as default values when installing games. If you want to change the settings of an already installed game, use the settings button in the game page.'
          )}
        </Alert>
      )}

      <TabPanel value={activeTab} idPrefix="settings-games" index={'wine'}>
        <SettingsCard
          glyph={WineIcon}
          title={t('settings.section.wineVersion', 'Wine')}
        >
          <WineVersionSelector />
          <WinePrefix />
          <CrossoverBottle />
        </SettingsCard>
        {!isCrossover && (
          <>
            <SettingsCard
              glyph={MonitorCog}
              title={t('settings.section.graphics', 'Graphics & translation')}
            >
              {!isAureliaProton && <AutoDXVK />}
              {isLinux && (
                <>
                  {!window.isSteamDeck && !isAureliaProton && <AutoDXVKNVAPI />}
                  {!isAureliaProton && <AutoVKD3D />}
                  <ProtonNvapi />
                  <Fsr4Upgrade />
<DlssUpgrade />
<UseOptiScaler />
                </>
              )}
              <HdrMode />
              {isMac && <EnableDXVKFpsLimit />}
            </SettingsCard>
            <SettingsCard
              glyph={SlidersHorizontal}
              title={t('settings.section.winePerformance', 'Performance')}
            >
              <EnableFsync />
              <DisableNTSync />
              <EnableWineWayland />
              <EnableWoW64 />
              <EnableMsync />
              <AdvertiseAvxForRosetta />
            </SettingsCard>
            <SettingsCard
              glyph={FlaskConical}
              title={t('settings.section.wineTools', 'Tools')}
            >
              <Tools />
            </SettingsCard>
          </>
        )}
      </TabPanel>

      <TabPanel value={activeTab} idPrefix="settings-games" index={'other'}>
        <SettingsCard
          glyph={Gauge}
          title={t('settings.section.performance', 'Performance & overlays')}
        >
          {!isNative && <ShowFPS />}
          <Mangohud />
          <GameMode />
          <NvidiaPrime />
        </SettingsCard>
        <SettingsCard
          glyph={MonitorCog}
          title={t('settings.section.runtimes', 'Runtimes')}
        >
          <PreferSystemLibs />
          <SteamRuntime />
          <AureliaLinuxRuntime />
        </SettingsCard>
        {showSteamCard && (
          <SettingsCard
            glyph={Gamepad2}
            title={t('settings.section.steam', 'Steam')}
          >
            <SteamLaunchTarget state={steamTargets} />
          </SettingsCard>
        )}
      </TabPanel>

      <TabPanel value={activeTab} idPrefix="settings-games" index={'advanced'}>
        <SettingsCard
          glyph={SlidersHorizontal}
          title={t('settings.section.launch', 'Launch options')}
        >
          {!isSideloaded && (
            <>
              <IgnoreGameUpdates />
              <OfflineMode />
            </>
          )}
          <VerboseLogs />
          <AlternativeExe />
          <LaunchOptionSelector />
          <LauncherArgs />
        </SettingsCard>
        <SettingsCard
          glyph={ScrollText}
          title={t('setting.scripts', 'Scripts')}
        >
          <Scripts />
        </SettingsCard>
        <SettingsCard
          glyph={TerminalSquare}
          title={t('settings.section.environment', 'Wrapper & environment')}
        >
          <WrappersTable />
          <EnvVariablesTable />
        </SettingsCard>
        {isLinux &&
          wineVersion?.type === 'proton' &&
          !isNative &&
          !disableUMU &&
          gameInfo?.runner !== 'steam' && (
            <SettingsCard
              glyph={FlaskConical}
              title={t('settings.section.umu', 'UMU (Proton)')}
            >
              <UmuGameId />
<DisableProtonFixes />
            </SettingsCard>
          )}
        {showPreferredLanguage && (
          <SettingsCard
            glyph={Globe}
            title={t('settings.section.language', 'Language & region')}
          >
            <PreferedLanguage />
          </SettingsCard>
        )}
      </TabPanel>

      <TabPanel value={activeTab} idPrefix="settings-games" index={'saves'}>
        <SettingsCard
          glyph={Save}
          title={t('settings.navbar.sync', 'Cloud saves sync')}
        >
          <SyncSaves />
        </SettingsCard>
      </TabPanel>

      <TabPanel value={activeTab} idPrefix="settings-games" index={'gamescope'}>
        <Gamescope />
      </TabPanel>

      {isLinux && (
        <TabPanel value={activeTab} idPrefix="settings-games" index={'legacy'}>
          <Alert variant="warning">
            {t(
              'settings.legacy_warning',
              'Warning: these settings are deprecated or only apply to older Proton/Wine builds. They are kept for troubleshooting.'
            )}
          </Alert>
          <SettingsCard
            glyph={Gauge}
            title={t('settings.section.legacySync', 'Synchronization')}
          >
            <EnableEsync />
          </SettingsCard>
          <SettingsCard
            glyph={MonitorCog}
            title={t('settings.section.legacyGraphics', 'Graphics')}
          >
            <EnableFSR />
            <EnableDXVKFpsLimit />
          </SettingsCard>
          {!isAureliaProton && (
            <>
              <SettingsCard
                glyph={ShieldAlert}
                title={t('settings.section.anticheat', 'Anti-cheat runtimes')}
              >
                <EacRuntime />
                <BattlEyeRuntime />
              </SettingsCard>
              <SettingsCard
                glyph={FlaskConical}
                title={t('settings.section.umu', 'UMU (Proton)')}
              >
                <DisableUMU />
              </SettingsCard>
            </>
          )}
        </TabPanel>
      )}

      {!isDefault && <FooterInfo />}
    </>
  )
}
