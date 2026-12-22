import {
  DefaultInstallPath,
  DownloadUnits,
  LibraryTopSection,
  MaxRecentGames,
  MaxWorkers,
  SteamPlatformSwitchInstall,
  WinePrefixesBasePath
} from '../components/general'
import {
  AnalyticsOptIn,
  AutoUpdateGames,
  BackupSaves,
  DesktopShortcuts,
  DiscordRPC,
  ExitToTray,
  HideChangelogOnStartup,
  MenuShortcuts,
  MinimizeOnGameLaunch,
  NoTrayIcon,
  PlaytimeSync,
  StartInConsoleMode,
  StartInTray,
  SteamShortcuts,
  UseDarkTrayIcon,
  UseFramelessWindow
} from '../components/toggles'
import { useTranslation } from 'react-i18next'
import {
  Bell,
  Download,
  FolderCog,
  Gamepad2,
  Globe,
  Monitor,
  ShieldCheck
} from 'lucide-react'
import LanguageSelector from 'frontend/components/UI/LanguageSelector'
import { ThemeSelector } from 'frontend/components/UI/ThemeSelector'
import { SettingsCard } from 'frontend/components/UI'

export default function GeneralSettings() {
  const { t } = useTranslation()

  return (
    <div className="settingsSections">
      <SettingsCard
        glyph={Monitor}
        title={t('settings.section.appearance', 'Appearance')}
      >
        <ThemeSelector />
        <UseFramelessWindow />
        <LibraryTopSection />
        <MaxRecentGames />
      </SettingsCard>

      <SettingsCard
        glyph={Globe}
        title={t('settings.section.language', 'Language & region')}
      >
        <LanguageSelector />
      </SettingsCard>

      <SettingsCard
        glyph={FolderCog}
        title={t('settings.section.locations', 'Locations')}
      >
        <DefaultInstallPath />
        <WinePrefixesBasePath />
      </SettingsCard>

      <SettingsCard
        glyph={Download}
        title={t('settings.section.downloads', 'Downloads')}
      >
        <AutoUpdateGames />
        <MaxWorkers />
        <SteamPlatformSwitchInstall />
        <DownloadUnits />
      </SettingsCard>

      <SettingsCard
        glyph={Gamepad2}
        title={t('settings.section.gameplay', 'Gameplay')}
      >
        <MinimizeOnGameLaunch />
        <PlaytimeSync />
        <BackupSaves />
        <DesktopShortcuts />
<MenuShortcuts />
<SteamShortcuts />
      </SettingsCard>

      <SettingsCard glyph={Bell} title={t('settings.section.system', 'System')}>
        <NoTrayIcon />
<ExitToTray />
<StartInTray />
        <UseDarkTrayIcon />
        <StartInConsoleMode />
        <HideChangelogOnStartup />
      </SettingsCard>

      <SettingsCard
        glyph={ShieldCheck}
        title={t('settings.section.privacy', 'Privacy')}
      >
        <DiscordRPC />
        <AnalyticsOptIn />
      </SettingsCard>
    </div>
  )
}
