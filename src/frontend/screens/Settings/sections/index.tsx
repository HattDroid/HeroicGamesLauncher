import SettingsContext from '../SettingsContext'
import {
  DetectedControllers,
  GamePadDelayRepeat,
  GamepadButtonMapping,
  GamepadDeadzone
} from '../components/gamepad'
import {
  DisableController,
  DisableGuideButton,
  EnableControllerInConsoleMode,
  DisableGOGPresence,
  ShowValveProton,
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
  RememberConsoleMode,
  StartInConsoleMode,
  StartInTray,
  SteamShortcuts,
  UseDarkTrayIcon,
  UseFramelessWindow
} from '../components/toggles'
import {
  Joystick,
  SlidersHorizontal,
  Usb,
  Boxes,
  Gamepad2,
  Package,
  Store,
  Bell,
  Download,
  FolderCog,
  Globe,
  Monitor,
  ShieldCheck
} from 'lucide-react'
import {
  AltAureliaBin,
  AltGOGdlBin,
  AltLegendaryBin,
  AltNileBin,
  AureliaDaemonIdleTimeout,
  DefaultSteamPath,
  EgsSettings,
  LegendaryApiTimeout,
  SteamLinuxRuntimeSettings,
  WindowsSteamRuntime
} from '../components/runners'
import { useContext } from 'react'
import ContextProvider from 'frontend/state/ContextProvider'
import {
  DefaultInstallPath,
  DownloadUnits,
  LibraryTopSection,
  MaxRecentGames,
  MaxWorkers,
  SteamPlatformSwitchInstall,
  WinePrefixesBasePath
} from '../components/general'
import { useTranslation } from 'react-i18next'
import {
  LanguageSelector,
  ThemeSelector
} from 'frontend/components/UI/selectors'
import { SettingsCard } from 'frontend/components/UI'

export function FooterInfo() {
  const { t } = useTranslation()
  const { isDefault, appName } = useContext(SettingsContext)

  const openConfigFile = () => window.api.showConfigFileInFolder(appName)

  return (
    <div className="settingsFooter">
      <span className="settingsFooter__hint">{t('info.settings')}</span>
      {!isDefault && (
        <span className="settingsFooter__appName">
          AppName:&nbsp;
          <button
            type="button"
            className="appNameButton"
            title={t(
              'settings.open-game-settings-file-hint',
              'Click to open game settings file'
            )}
            onClick={openConfigFile}
          >
            {appName}
          </button>
        </span>
      )}
    </div>
  )
}

export function GamepadSettings() {
  const { t } = useTranslation()

  return (
    <div className="settingsSections">
      <SettingsCard
        glyph={Joystick}
        title={t('settings.section.controller', 'Controller')}
        description={t(
          'settings.gamepad.description',
          'Navigation, repeat speed and how forgiving the sticks are'
        )}
      >
        <DisableController />
        <EnableControllerInConsoleMode />
        <DisableGuideButton />
        <GamepadDeadzone />
        <GamePadDelayRepeat />
      </SettingsCard>

      <SettingsCard
        glyph={SlidersHorizontal}
        title={t('settings.gamepad.buttonMapping.title', 'Button mapping')}
        description={t(
          'settings.gamepad.buttonMapping.description',
          'Choose which physical button triggers each action'
        )}
      >
        <GamepadButtonMapping />
      </SettingsCard>

      <SettingsCard
        glyph={Usb}
        title={t('settings.gamepad.detected.title', 'Detected controller')}
        description={t(
          'settings.gamepad.detected.description',
          'What the system reports for each connected controller. Handy for third-party pads that map incorrectly.'
        )}
      >
        <DetectedControllers />
      </SettingsCard>
    </div>
  )
}

export function RunnersSettings() {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const isLinux = platform === 'linux'

  return (
    <div className="settingsSections">
      <SettingsCard
        glyph={Gamepad2}
        title={t('settings.section.epic', 'Epic Games')}
      >
        <AltLegendaryBin />
        <LegendaryApiTimeout />
        <EgsSettings />
      </SettingsCard>

      <SettingsCard glyph={Store} title={t('settings.section.gog', 'GOG')}>
        <AltGOGdlBin />
        <DisableGOGPresence />
      </SettingsCard>

      <SettingsCard
        glyph={Package}
        title={t('settings.section.amazon', 'Amazon Games')}
      >
        <AltNileBin />
      </SettingsCard>

      <SettingsCard glyph={Boxes} title={t('settings.section.steam', 'Steam')}>
        <AltAureliaBin />
        <DefaultSteamPath />
        <WindowsSteamRuntime />
        <ShowValveProton />
        {isLinux && <SteamLinuxRuntimeSettings />}
        <AureliaDaemonIdleTimeout />
      </SettingsCard>
    </div>
  )
}

export function GeneralSettings() {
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
        <RememberConsoleMode />
        <HideChangelogOnStartup />
      </SettingsCard>

      <SettingsCard
        glyph={ShieldCheck}
        title={t('settings.section.privacy', 'Privacy')}
      >
        <DiscordRPC />
      </SettingsCard>
    </div>
  )
}
