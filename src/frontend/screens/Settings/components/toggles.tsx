import { ComponentType, ReactNode, useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { MenuItem } from '@mui/material'
import { TriangleAlert } from 'lucide-react'
import { AppSettings, Runner, WineInstallation } from 'common/types'
import { formatSize } from 'common/format'
import {

  SelectField,
  TextInputField,
  ToggleSwitch
} from 'frontend/components/UI'
import { getGameInfo } from 'frontend/helpers'
import {
  setControllerEnabledInConsole,
  toggleControllerIsDisabled,
  updateGamepadActions
} from 'frontend/helpers/gamepad'
import useSetting from 'frontend/hooks/useSetting'
import ContextProvider from 'frontend/state/ContextProvider'
import { useDisplayUnits } from 'frontend/state/DisplayUnits'
import { ContextType } from 'frontend/types'
import SettingsContext from '../SettingsContext'
import { defaultWineVersion } from '../util'

// The settings which are on or off
type Flag = {
  [K in keyof AppSettings]-?: NonNullable<AppSettings[K]> extends boolean
    ? K
    : never
}[keyof AppSettings]

interface State {
  t: TFunction
  context: ContextType
  appName: string
  runner?: Runner
  isDefault: boolean
  isLinux: boolean
  isMac: boolean
  isWin: boolean
  isLinuxNative: boolean
  isMacNative: boolean
  wine: WineInstallation
  isOn: (flag: Flag) => boolean
  set: (flag: Flag, value: boolean) => void
}

interface Texts {
  title: string
  description?: string
  info?: ReactNode
  // Shown in place of the title while `work` runs
  busy?: string
}

interface Options {
  // Value of a setting which was never changed
  initial?: boolean
  // The switch shows the opposite of the setting
  inverted?: boolean
  // Leaves the switch out
  when?: (state: State) => boolean
  // Shows the switch as off, and disabled
  off?: (state: State) => boolean
  disabled?: (state: State) => boolean
  // Has to be accepted before turning it on
  confirm?: (t: TFunction) => {
    title: string
    message: string
    yes: string
    no: string
  }
  // Runs before saving, which only happens if it returns true
  work?: (value: boolean, state: State) => Promise<boolean>
  // Runs after saving
  after?: (value: boolean, state: State) => void
  // Shown below the switch while it is on
  More?: ComponentType
}

const toggle = (
  flag: Flag,
  htmlId: string,
  texts: (t: TFunction, state: State) => Texts,
  options: Options = {}
) =>
  function SettingToggle() {
    const { initial = false, inverted, confirm, work, after, More } = options
    const { t } = useTranslation()
    const context = useContext(ContextProvider)
    const settings = useContext(SettingsContext)
    const [busy, setBusy] = useState(false)

    const { platform } = context
    const state: State = {
      t,
      context,
      appName: settings.appName,
      runner: settings.runner,
      isDefault: settings.isDefault,
      isLinux: platform === 'linux',
      isMac: platform === 'darwin',
      isWin: platform === 'win32',
      isLinuxNative: settings.isLinuxNative,
      isMacNative: settings.isMacNative,
      wine: settings.getSetting('wineVersion', defaultWineVersion),
      isOn: (flag) => settings.getSetting(flag, false),
      set: settings.setSetting
    }

    if (options.when && !options.when(state)) return <></>

    const value = settings.getSetting(flag, initial)
    const isOff = options.off?.(state) ?? false
    const { title, busy: busyTitle, ...rest } = texts(t, state)

    const save = async () => {
      if (work) {
        setBusy(true)
        const worked = await work(!value, state)
        setBusy(false)
        if (!worked) return
      }
      settings.setSetting(flag, !value)
      after?.(!value, state)
    }

    const handleChange = () => {
      if (value || !confirm) return void save()

      const { title, message, yes, no } = confirm(t)
      context.showDialogModal({
        title,
        message,
        buttons: [{ text: yes, onClick: () => void save() }, { text: no }],
        type: 'MESSAGE'
      })
    }

    return (
      <>
        <ToggleSwitch
          htmlId={htmlId}
          value={!isOff && value !== Boolean(inverted)}
          handleChange={handleChange}
          title={(busy && busyTitle) || title}
          fading={busy}
          disabled={busy || isOff || options.disabled?.(state)}
          {...rest}
        />
        {value && More && <More />}
      </>
    )
  }

const onLinuxWine = ({ isLinux, isLinuxNative }: State) =>
  isLinux && !isLinuxNative
const onProton = ({ isLinux, wine }: State) =>
  isLinux && wine.type === 'proton'
const onProtonFork = (state: State) =>
  onProton(state) && /GE-Proton|Proton-CachyOS|EM-/i.test(state.wine.name)
const usesDxmt = ({ wine }: State) =>
  wine.bin.includes('toolkit') || wine.name.endsWith('-DXMT')
const withoutTray = ({ isOn }: State) => isOn('noTrayIcon')

/* General */

export const AutoUpdateGames = toggle(
  'autoUpdateGames',
  'autoUpdateGames',
  (t) => ({
    title: t('setting.autoUpdateGames', 'Automatically update games'),
    description: t(
      'setting.autoUpdateGames-description',
      'Download game updates as soon as they are released'
    )
  }),
  { initial: true }
)

export const UseFramelessWindow = toggle(
  'framelessWindow',
  'framelessWindow',
  (t) => ({
    title: t(
      'setting.frameless-window.description',
      'Use frameless window (requires restart)'
    ),
    description: t(
      'setting.framelessWindow.description',
      'Hide the native title bar and use Heroic’s own window controls'
    )
  }),
  {
    when: () => !window.isSteamDeckGameMode,
    confirm: (t) => ({
      title: t(
        'setting.frameless-window.confirmation.title',
        'Experimental feature ahead'
      ),
      message: t(
        'setting.frameless-window.confirmation.message',
        'This feature is still experimental. Please report any issues you encounter with it on GitHub.'
      ),
      yes: t('box.ok'),
      no: t('button.cancel')
    })
  }
)

export const MinimizeOnGameLaunch = toggle(
  'minimizeOnLaunch',
  'minimizeOnLaunch',
  (t) => ({
    title: t('setting.minimize-on-launch', 'Minimize Heroic after game launch'),
    description: t(
      'setting.minimizeOnLaunch.description',
      'Send Heroic to the background once a game starts'
    )
  }),
  { off: withoutTray }
)

export const PlaytimeSync = toggle(
  'disablePlaytimeSync',
  'disablePlaytimeSync',
  (t) => ({
    title: t('setting.disablePlaytimeSync', 'Disable playtime synchronization'),
    description: t(
      'setting.playtimeSync.description',
      'Keep your recorded playtime in sync with the store'
    ),
    info: t(
      'help.disablePlaytimeSync',
      "Disables playtime synchronization with given store's servers"
    )
  })
)

const SaveBackupSize = () => {
  const { t } = useTranslation()
  const units = useDisplayUnits((state) => state.units)
  const [maxSize, setMaxSize] = useSetting('maxSaveBackupSize', 1)

  return (
    <SelectField
      label={t('setting.maxSaveBackupSize', 'Backup size limit')}
      htmlId="setMaxSaveBackupSize"
      extraClass="smaller"
      onChange={(event) => setMaxSize(Number(event.target.value))}
      value={maxSize.toString()}
    >
      {[1, 2, 5, 10].map((gib) => (
        <MenuItem key={gib} value={gib}>
          {formatSize(gib * 1024 ** 3, units)}
        </MenuItem>
      ))}
    </SelectField>
  )
}

export const BackupSaves = toggle(
  'backupSaves',
  'backupSaves',
  (t) => ({
    title: t('setting.backupSaves', 'Back up saves on every sync'),
    description: t(
      'setting.backupSaves-description',
      'Store a backup of changed save files on every sync'
    ),
    info: t(
      'help.backupSaves',
      'Backups are incremental and stored in the Saves_Backup folder inside your default install path'
    )
  }),
  { initial: true, More: SaveBackupSize }
)

export const DesktopShortcuts = toggle(
  'addDesktopShortcuts',
  'shortcutsToDesktop',
  (t) => ({
    title: t(
      'setting.adddesktopshortcuts',
      'Add desktop shortcuts automatically'
    ),
    description: t(
      'setting.addgamestosteam-description',
      'Create a Steam shortcut whenever a game is installed'
    )
  }),
  { when: ({ isWin, isLinux }) => isWin || isLinux }
)

export const MenuShortcuts = toggle(
  'addStartMenuShortcuts',
  'shortcutsToMenu',
  (t, { isWin, isLinux }) => ({
    title:
      isWin || isLinux
        ? t(
            'setting.addgamestostartmenu',
            'Add games to start menu automatically'
          )
        : t(
            'setting.addgamestoapplications',
            'Add games to applications automatically'
          ),
    description: t(
      'setting.addgamestoapplications-description',
      'Create an app shortcut whenever a game is installed.'
    )
  })
)

export const SteamShortcuts = toggle(
  'addSteamShortcuts',
  'shortcutsToSteam',
  (t) => ({
    title: t('setting.addgamestosteam', 'Add games to Steam automatically'),
    description: t(
      'setting.addgamestosteam-real-description',
      'Add each installed game to your Steam library as a shortcut.'
    )
  })
)

export const NoTrayIcon = toggle('noTrayIcon', 'noTrayIcon', (t) => ({
  title: t('setting.no-tray-icon', 'Hide system tray icon (requires restart)'),
  description: t(
    'setting.exit-to-tray-description',
    'Keep Heroic running in the system tray instead of quitting'
  )
}))

export const ExitToTray = toggle(
  'exitToTray',
  'exitToTray',
  (t) => ({ title: t('setting.exit-to-tray', 'Exit to system tray') }),
  { off: withoutTray }
)

export const StartInTray = toggle(
  'startInTray',
  'startInTray',
  (t) => ({ title: t('setting.start-in-tray', 'Start minimized') }),
  { off: withoutTray, disabled: ({ isOn }) => !isOn('exitToTray') }
)

export const UseDarkTrayIcon = toggle(
  'darkTrayIcon',
  'changeTrayColor',
  (t) => ({
    title: t('setting.darktray', 'Use Dark Tray Icon (needs restart)'),
    description: t(
      'setting.darktrayicon.description',
      'Use the dark variant of the tray icon, better on light panels'
    )
  }),
  { after: () => window.api.changeTrayColor() }
)

export const StartInConsoleMode = toggle(
  'startInConsoleMode',
  'startInConsoleMode',
  (t) => ({
    title: t('setting.start-in-console-mode', 'Start in console mode'),
    description: t(
      'setting.start-in-console-mode-description',
      'Open Heroic in the big-picture interface built for controllers'
    )
  })
)

export const HideChangelogOnStartup = toggle(
  'hideChangelogsOnStartup',
  'hideChangelogsOnStartup',
  (t) => ({
    title: t(
      'setting.hideChangelogsOnStartup',
      "Don't show changelogs on startup"
    ),
    description: t(
      'setting.hideChangelogsOnStartup-description',
      'Skip the release notes shown after Heroic updates'
    )
  }),
  { after: (value, { context }) => context.setHideChangelogsOnStartup(value) }
)

export const DiscordRPC = toggle('discordRPC', 'discordRPC', (t) => ({
  title: t('setting.discordRPC', 'Enable Discord rich presence'),
  description: t(
    'setting.discordRPC-description',
    'Show the game you are playing on your Discord profile'
  )
}))

export const AnalyticsOptIn = toggle(
  'analyticsOptIn',
  'analyticsOptIn',
  (t) => ({
    title: t(
      'setting.analyticsOptIn',
      'Send anonymous data to help Heroic development'
    ),
    description: t(
      'setting.analytics.description',
      'Share anonymous usage data to help improve Heroic'
    ),
    info: t(
      'help.analytics',
      'Enables Heroic to collect 100% anonymous usage data to help improve the application. Needs restart to take effect.'
    )
  })
)

/* Gamepad */

export const DisableController = toggle(
  'disableController',
  'disableController',
  (t) => ({
    title: t(
      'setting.disable_controller',
      'Disable Heroic navigation using controller'
    ),
    description: t(
      'setting.disableController.description',
      'Stop Heroic from responding to gamepad input'
    )
  }),
  { after: (value) => toggleControllerIsDisabled(value) }
)

export const EnableControllerInConsoleMode = toggle(
  'enableControllerInConsoleMode',
  'enableControllerInConsoleMode',
  (t) => ({
    title: t(
      'setting.enable-controller-in-console-mode',
      'Always enable controller in Console Mode'
    )
  }),
  { initial: true, after: (value) => setControllerEnabledInConsole(value) }
)

export const DisableGuideButton = toggle(
  'disableGuideButton',
  'disableGuideButton',
  (t) => ({
    title: t('setting.disable_guide_button', 'Disable console mode shortcut'),
    description: t(
      'setting.disableGuideButton.description',
      'Stop the Guide/PS button from opening console mode. You can still enter it from the library.'
    )
  }),
  { after: () => void updateGamepadActions() }
)

/* Runners */

export const DisableGOGPresence = toggle(
  'disableGOGPresence',
  'disableGOGPresence',
  (t) => ({
    title: t('setting.disable_gog_presence', 'Disable GOG presence updates'),
    description: t(
      'setting.disable-gog-presence.description',
      'Stop sharing which GOG game you are playing with your friends'
    )
  })
)

export const ShowValveProton = toggle(
  'showValveProton',
  'showValveProton',
  (t) => ({
    title: t(
      'setting.show_valve_proton.label',
      'Allow using Valve Proton builds to run games'
    )
  }),
  {
    when: ({ isLinux }) => isLinux,
    confirm: (t) => ({
      title: t(
        'setting.show_valve_proton.confirmation.title',
        'Are you sure?'
      ),
      message: t(
        'setting.show_valve_proton.confirmation.message',
        "We recommend custom Proton forks (GE-Proton, Proton-CachyOS, etc.) to be used with Heroic because Valve's Proton builds lack winetricks and protofixes. You can still use them if you want."
      ),
      yes: t(
        'setting.show_valve_proton.confirmation.show',
        'I understand, show them'
      ),
      no: t(
        'setting.show_valve_proton.confirmation.dont_show',
        "Don't show them"
      )
    })
  }
)

export const DownloadProtonToSteam = toggle(
  'downloadProtonToSteam',
  'download-proton-to-steam',
  (t) => ({
    title: t(
      'setting.download-proton-steam',
      'Download GE-Proton to Steam directory'
    ),
    info: t(
      'help.download_proton_steam',
      "When enabled, GE-Proton will be downloaded directly to the Steam compatibility tools directory instead of the default Heroic path. It will use the Steam path set in the 'default Steam path' setting above."
    )
  }),
  { when: ({ isLinux }) => isLinux }
)

/* Advanced */

export const DownloadNoHTTPS = toggle(
  'downloadNoHttps',
  'downloadNoHttps',
  (t) => ({
    title: t(
      'setting.download-no-https',
      'Download games without HTTPS (useful for CDNs e.g. LanCache)'
    ),
    description: t(
      'setting.download-no-https-description',
      'Skip HTTPS when fetching game files, useful with a local CDN cache'
    )
  })
)

export const DisableLogs = toggle('disableLogs', 'disableLogs', (t) => ({
  title: t('setting.disable_logs', 'Disable logs'),
  info: t(
    'help.disable_logs',
    'Toggle this checkbox ON to disable most of the writes to log files (critical information is always logged). Make sure to turn OFF this setting before reporting any issue.'
  )
}))

export const DisableDiscounts = toggle(
  'disableDiscounts',
  'disableDiscounts',
  (t) => ({ title: t('setting.disableDiscounts', 'Disable deals page') }),
  { after: (value, { context }) => context.setDisableDiscounts(value) }
)

export const DisableGOGAffiliate = toggle(
  'enableGOGAffiliate',
  'disableGOGAffiliate',
  (t) => ({
    title: t('setting.disableGOGAffiliate', 'Disable GOG affiliate link'),
    description: t(
      'setting.disableGOGAffiliateDescription',
      'Buying GOG games through Heroic helps support the project.'
    )
  }),
  {
    inverted: true,
    after: (value, { context }) => context.setDisableGOGAffiliate(!value)
  }
)

export const DisableHumbleAffiliate = toggle(
  'enableHumbleAffiliate',
  'disableHumbleAffiliate',
  (t) => ({
    title: t('setting.disableHumbleAffiliate', 'Disable Humble affiliate link'),
    description: t(
      'setting.disableHumbleAffiliateDescription',
      'Buying Humble Bundle games through Heroic helps support the project.'
    )
  }),
  {
    inverted: true,
    after: (value, { context }) => context.setDisableHumbleAffiliate(!value)
  }
)

export const AllowInstallationBrokenAnticheat = toggle(
  'allowInstallationBrokenAnticheat',
  'disableAnticheatCheck',
  (t) => ({
    title: t(
      'setting.allow_installation_broken_anticheat.label',
      'Allow installation of games with broken or denied anticheat'
    ),
    description: t(
      'setting.allow-broken-anticheat.description',
      'Install titles even when their anticheat is known not to work on this system'
    )
  }),
  {
    confirm: (t) => ({
      title: t(
        'setting.allow_installation_broken_anticheat.confirmation.title',
        'Are you sure?'
      ),
      message: t(
        'setting.allow_installation_broken_anticheat.confirmation.message',
        "Games with broken or denied anticheat may run, but multiplayer features won't work. Do not ask for support if you install them knowing this."
      ),
      yes: t(
        'setting.allow_installation_broken_anticheat.confirmation.understand',
        'I understand'
      ),
      no: t('box.no')
    })
  }
)

export const HideWindowOnProtocolLaunch = toggle(
  'hideWindowOnProtocolLaunch',
  'hideWindowOnProtocolLaunch',
  (t) => ({
    title: t(
      'setting.hide-window-on-protocol-launch',
      'Hide Heroic window when launching games from heroic:// links'
    ),
    info: t(
      'help.hide-window-on-protocol-launch',
      "Keeps the Heroic window hidden when a game is launched from an external shortcut, like the 'add to Steam' feature."
    )
  })
)

/* Games, launching */

export const VerboseLogs = toggle(
  'verboseLogs',
  'verboseLogs',
  (t) => ({
    title: t('setting.verboseLogs.description', 'Enable verbose logs'),
    description: t(
      'setting.verboseLogs.hint',
      'Record a detailed log on every launch, useful for reporting problems'
    )
  }),
  { initial: true }
)

export const IgnoreGameUpdates = toggle(
  'ignoreGameUpdates',
  'ignoreGameUpdates',
  (t) => ({
    title: t('setting.ignoreGameUpdates', 'Ignore game updates'),
    description: t(
      'setting.ignoreGameUpdates-description',
      'Never update this game, even when a new version is available'
    )
  }),
  { when: ({ isDefault }) => !isDefault }
)

const OfflineWarning = () => {
  const { t } = useTranslation()
  const { appName, runner } = useContext(SettingsContext)
  const [canRunOffline, setCanRunOffline] = useState(true)

  useEffect(() => {
    if (!runner) return
    void getGameInfo(appName, runner).then((info) => {
      if (info) setCanRunOffline(info.canRunOffline)
    })
  }, [])

  if (canRunOffline) return null
  return (
    <div className="infoBox saves-warning">
      <TriangleAlert size={18} color="yellow" />
      {t(
        'settings.offline.warning',
        'This game does not explicitly allow offline mode, turn this on at your own risk. The game may not work.'
      )}
    </div>
  )
}

export const OfflineMode = toggle(
  'offlineMode',
  'offlinemode',
  (t) => ({
    title: t('setting.offlinemode'),
    description: t(
      'setting.offlinemode-description',
      'Launch this game without connecting to the store'
    )
  }),
  {
    when: ({ isDefault, runner }) => !isDefault && runner === 'legendary',
    More: OfflineWarning
  }
)

/* Games, Wine graphics */

export const AutoDXVK = toggle(
  'autoInstallDxvk',
  'autodxvk',
  (t) => ({
    title: t('setting.autodxvk', 'Auto install/update DXVK on prefix'),
    busy: t('please-wait', 'Please wait...'),
    description: t(
      'setting.autodxvk-description',
      'Translate DirectX 9, 10 and 11 calls to Vulkan for better performance'
    ),
    info: t(
      'help.dxvk',
      'DXVK is a Vulkan-based translational layer for DirectX 9, 10 and 11 games. Enabling may improve compatibility. Might cause issues especially for older DirectX games.'
    )
  }),
  {
    when: (state) => state.wine.type === 'wine' && !usesDxmt(state),
    disabled: ({ isLinux, isOn }) =>
      isLinux && (isOn('autoInstallDxvkNvapi') || isOn('autoInstallVkd3d')),
    work: (value, { appName }) =>
      window.api.toggleDXVK({ appName, action: value ? 'backup' : 'restore' })
  }
)

export const AutoDXVKNVAPI = toggle(
  'autoInstallDxvkNvapi',
  'autodxvknvapi',
  (t) => ({
    title: t(
      'setting.autodxvknvapi',
      'Auto install/update DXVK-NVAPI on prefix'
    ),
    busy: t('please-wait', 'Please wait...'),
    description: t(
      'setting.autodxvknvapi-description',
      'Expose NVIDIA features such as DLSS to games running through DXVK'
    ),
    info: t(
      'help.dxvknvapi',
      'DXVK-NVAPI is an implementation of NVAPI built on top of DXVK and the linux native NVAPI, it allows for the usage of DLSS on Nvidia GPUs.'
    )
  }),
  {
    when: ({ wine }) => wine.type === 'wine',
    disabled: ({ isOn }) => !isOn('autoInstallDxvk'),
    work: (value, { appName }) =>
      window.api.toggleDXVKNVAPI({
        appName,
        action: value ? 'backup' : 'restore'
      })
  }
)

export const AutoVKD3D = toggle(
  'autoInstallVkd3d',
  'autovkd3d',
  (t) => ({
    title: t('setting.autovkd3d', 'Auto install/update VKD3D on prefix'),
    busy: t('please-wait', 'Please wait...'),
    description: t(
      'setting.autovkd3d-description',
      'Translate DirectX 12 calls to Vulkan'
    ),
    info: t(
      'help.vkd3d',
      'VKD3D is a Vulkan-based translational layer for DirectX 12 games. Enabling may improve compatibility significantly. Has no effect on older DirectX games, it requires DXVK.'
    )
  }),
  {
    when: ({ wine }) => wine.type !== 'proton',
    disabled: ({ isOn }) => !isOn('autoInstallDxvk'),
    work: (value, { appName }) =>
      window.api.toggleVKD3D({ appName, action: value ? 'backup' : 'restore' })
  }
)

export const Fsr4Upgrade = toggle(
  'fsr4Upgrade',
  'fsr4Upgrade',
  (t) => ({
    title: t('setting.fsr4Upgrade', 'Upgrade FSR 3.1 to FSR 4'),
    description: t(
      'setting.fsr4Upgrade-description',
      'Replace the game FSR 3.1 DLL with FSR 4 when supported'
    ),
    info: t(
      'help.fsr4Upgrade',
      'Requires GE-Proton, Proton-CachyOS or umu-protonfixes. Valve Proton may already ship the updated DLL.'
    )
  }),
  { when: onProtonFork }
)

export const DlssUpgrade = toggle(
  'dlssUpgrade',
  'dlssUpgrade',
  (t) => ({
    title: t('setting.dlssUpgrade', 'Upgrade DLSS / Streamline'),
    description: t(
      'setting.dlssUpgrade-description',
      'Use newer DLSS and Streamline DLLs, including multi-frame generation'
    ),
    info: t(
      'help.dlssUpgrade',
      'Requires GE-Proton or Proton-CachyOS and an NVIDIA RTX GPU. Valve Proton ignores these variables.'
    )
  }),
  { when: onProtonFork }
)

export const UseOptiScaler = toggle(
  'useOptiScaler',
  'useOptiScaler',
  (t) => ({
    title: t('setting.useOptiScaler', 'Enable OptiScaler'),
    description: t(
      'setting.useOptiScaler-description',
      'Inject OptiScaler to remap DLSS, FSR and XeSS upscalers'
    ),
    info: t(
      'help.useOptiScaler',
      'Requires GE-Proton, Proton-CachyOS or umu-protonfixes. Useful on AMD GPUs to run FSR 4 in games that only expose DLSS.'
    )
  }),
  { when: onProtonFork }
)

const FsrSharpness = () => {
  const { t } = useTranslation()
  const [maxSharpness, setFsrSharpness] = useSetting('maxSharpness', 5)

  return (
    <SelectField
      htmlId="setFsrSharpness"
      onChange={(event) => setFsrSharpness(Number(event.target.value))}
      value={maxSharpness.toString()}
      label={t('setting.FsrSharpnessStrenght', 'FSR sharpness strength')}
      extraClass="smaller"
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <MenuItem key={n} value={n}>
          {n}
        </MenuItem>
      ))}
    </SelectField>
  )
}

export const EnableFSR = toggle(
  'enableFSR',
  'enableFSR',
  (t) => ({
    title: t('setting.enableFSRHack', 'Wine FSR 1 (fshack, X11 only)'),
    description: t(
      'setting.enableFSRHack-description',
      'Legacy fullscreen upscaling for DirectX games (X11 only)'
    ),
    info: t(
      'help.amdfsr',
      "AMD's FSR 1.0 fullscreen hack only works with GE-Proton/TKG under X11. It is not available in Valve Proton or upstream Wine and is incompatible with Wine-Wayland."
    )
  }),
  { when: onLinuxWine, More: FsrSharpness }
)

const FpsCap = () => {
  const { t } = useTranslation()
  const [fpsCap, setFpsCap] = useSetting('DXVKFpsCap', '')

  return (
    <TextInputField
      htmlId="DXVKFpsLimitValue"
      placeholder={t(
        'placeholder.dxvkfpsvalue',
        'Positive integer value (e.g. 30, 60, ...)'
      )}
      value={fpsCap}
      onChange={setFpsCap}
    />
  )
}

export const EnableDXVKFpsLimit = toggle(
  'enableDXVKFpsLimit',
  'enableDXVKFpsLimit',
  (t) => ({
    title: t('setting.dxfpslimit', 'Limit DirectX games FPS'),
    description: t(
      'setting.dxfpslimit-description',
      'Cap the frame rate of DirectX games to reduce heat and power draw'
    ),
    info: t(
      'help.dxfpslimit',
      'Sets a frame rate cap for DirectX games (9-12)'
    )
  }),
  {
    when: (state) =>
      !state.isWin &&
      !state.isLinuxNative &&
      !state.isMacNative &&
      !usesDxmt(state),
    More: FpsCap
  }
)

/* Games, Wine performance */

export const EnableEsync = toggle('enableEsync', 'esyncToggle', (t) => ({
  title: t('setting.esync', 'Enable Esync (legacy)'),
  description: t(
    'setting.esync-description',
    'Legacy eventfd synchronisation, only used by older Proton/Wine builds'
  ),
  info: t(
    'help.esync',
    'Esync is only relevant for Proton 10 and older patched Wine builds. It was removed from Proton 11 and is ignored by upstream Wine.'
  )
}))

export const EnableFsync = toggle(
  'enableFsync',
  'fsyncToggle',
  (t) => ({
    title: t('setting.fsync', 'Fsync fallback'),
    description: t(
      'setting.fsync-description',
      'Use fsync only when NTSync is unavailable'
    ),
    info: t(
      'help.fsync',
      'Fsync is only used as a fallback when NTSync is unavailable, for example on kernels older than 6.14 or when /dev/ntsync is not available.'
    )
  }),
  { when: onLinuxWine }
)

export const DisableNTSync = toggle(
  'disableNTSync',
  'disableNTSync',
  (t) => ({
    title: t('setting.disableNTSync', 'Disable NTSync (troubleshooting)'),
    description: t(
      'setting.disableNTSync-description',
      'Fall back to fsync/wineserver when a game hangs or stutters with NTSync'
    ),
    info: t(
      'help.disableNTSync',
      'NTSync is enabled automatically on kernels 6.14 and newer. Disabling it is only useful for troubleshooting regressions in specific games.'
    )
  }),
  { when: onProtonFork }
)

export const EnableWineWayland = toggle(
  'enableWineWayland',
  'wineWaylandToggle',
  (t) => ({
    title: t('setting.wineWayland', 'Force Wine-Wayland (experimental)'),
    description: t(
      'setting.wineWayland-description',
      'Run the game through the experimental Wine-Wayland driver'
    ),
    info: t(
      'help.wine-wayland',
      'The Wine-Wayland driver allows games to run natively under the Wayland display protocol. It is still experimental and may break some games. On GE-Proton and Proton-CachyOS this uses PROTON_ENABLE_WAYLAND; Valve Proton may ignore it.'
    )
  }),
  { when: onLinuxWine }
)

export const EnableWoW64 = toggle(
  'enableWoW64',
  'WoW64Toggle',
  (t) => ({
    title: t('setting.WoW64', 'Force new WoW64 mode'),
    description: t(
      'setting.wow64.description',
      'Run 32-bit games inside a 64-bit prefix, no separate prefix needed'
    ),
    info: t(
      'help.WoW64',
      'The new WoW64 mode runs 32-bit Windows games on a 64-bit Wine prefix without 32-bit host libraries. It is fully supported in Wine 11, but still opt-in in Proton.'
    )
  }),
  { when: onLinuxWine }
)

export const EnableMsync = toggle(
  'enableMsync',
  'msyncToggle',
  (t) => ({
    title: t('setting.msync', 'Enable Msync'),
    description: t(
      'setting.msync-description',
      'Speed up multi-threaded games using macOS synchronisation primitives'
    ),
    info: t(
      'help.msync',
      'Msync aims to reduce wineserver overhead in CPU-intensive games. Enabling may improve performance on supported linux kernels.'
    )
  }),
  {
    when: ({ isMac, isMacNative, wine }) =>
      isMac && !isMacNative && !wine.name.endsWith('-DXMT')
  }
)

export const AdvertiseAvxForRosetta = toggle(
  'advertiseAvxForRosetta',
  'advertiseAvxForRosettaToggle',
  (t) => ({
    title: t('setting.advertiseAvxForRosetta', 'Advertise AVX for Rosetta'),
    description: t(
      'setting.advertiseAvxForRosetta-description',
      'Tell games that AVX is available, required by some titles under Rosetta'
    ),
    info: t(
      'help.advertiseAvxForRosetta',
      'Enables AVX instruction set support when running windows games through Rosetta on Apple Silicon macs. This may be required for some games like Death Stranding that need AVX support.'
    )
  }),
  {
    when: ({ isMac, isMacNative, wine }) =>
      isMac && !isMacNative && wine.type !== 'wine'
  }
)

/* Games, overlays and runtimes */

export const ShowFPS = toggle(
  'showFps',
  'showFPS',
  (t, { isLinux }) => ({
    title: isLinux
      ? t('setting.showfps', 'Show FPS (DX9, 10 and 11)')
      : t('setting.showMetalOverlay', 'Show stats overlay'),
    description: t(
      'setting.showfps-description',
      'Draw a frame rate counter on top of the game'
    )
  }),
  { when: ({ isWin }) => !isWin }
)

export const Mangohud = toggle(
  'showMangohud',
  'mongohud',
  (t) => ({
    title: t('setting.mangohud'),
    description: t(
      'setting.mangohud-description',
      'Show an overlay with frame rate, temperatures and system load'
    ),
    info: t(
      'help.mangohud',
      'MangoHUD is an overlay that displays and monitors FPS, temperatures, CPU/GPU load and other system resources.'
    )
  }),
  { when: ({ isLinux }) => isLinux }
)

export const GameMode = toggle(
  'useGameMode',
  'gamemode',
  (t) => ({
    title: t('setting.gamemode'),
    description: t(
      'setting.gamemode-description',
      'Ask the system to prioritise the game while it runs'
    ),
    info: t(
      'help.gamemode',
      'Feral GameMode applies automatic and temporary tweaks to the system when running games. Enabling may improve performance.'
    )
  }),
  {
    when: ({ isLinux }) => isLinux,
    after: (value, { t, isOn, set, context }) => {
      if (value || !isOn('eacRuntime') || !window.isFlatpak) return
      context.showDialogModal({
        title: t(
          'settings.gameMode.eacRuntimeEnabled.title',
          'EAC runtime enabled'
        ),
        message: t(
          'settings.gameMode.eacRuntimeEnabled.message',
          "The EAC runtime is enabled, which won't function correctly without GameMode. Do you want to disable the EAC runtime and GameMode?"
        ),
        buttons: [
          { text: t('box.yes'), onClick: () => set('eacRuntime', false) },
          { text: t('box.no') }
        ]
      })
    }
  }
)

const installRuntime = async (
  name: Parameters<typeof window.api.downloadRuntime>[0]
) =>
  (await window.api.isRuntimeInstalled(name)) ||
  window.api.downloadRuntime(name)

export const EacRuntime = toggle(
  'eacRuntime',
  'eacRuntime',
  (t) => ({
    title: t('settings.eacRuntime.name', 'EasyAntiCheat runtime (legacy)'),
    busy: t('settings.eacRuntime.installing', 'Installing EAC runtime...'),
    description: t(
      'settings.eacRuntime.hint',
      'Legacy runtime for games protected with EasyAntiCheat'
    )
  }),
  {
    when: ({ isLinux }) => isLinux,
    work: async (value, { t, isOn, set, context }) => {
      if (!value) return true
      if (window.isFlatpak && !isOn('useGameMode')) {
        context.showDialogModal({
          title: t(
            'settings.eacRuntime.gameModeRequired.title',
            'GameMode required'
          ),
          message: t(
            'settings.eacRuntime.gameModeRequired.message',
            'GameMode is required for the EAC runtime to work on Flatpak. Do you want to enable it now?'
          ),
          buttons: [
            { text: t('box.yes'), onClick: () => set('useGameMode', true) },
            { text: t('box.no') }
          ]
        })
      }
      return installRuntime('eac_runtime')
    }
  }
)

export const BattlEyeRuntime = toggle(
  'battlEyeRuntime',
  'battlEyeRuntime',
  (t) => ({
    title: t(
      'settings.battlEyeRuntime.name',
      'BattlEye AntiCheat runtime (legacy)'
    ),
    busy: t(
      'settings.battlEyeRuntime.installing',
      'Installing BattlEye runtime...'
    ),
    description: t(
      'settings.battlEyeRuntime.hint',
      'Legacy runtime for games protected with BattlEye'
    )
  }),
  {
    when: ({ isLinux }) => isLinux,
    work: async (value) => !value || installRuntime('battleye_runtime')
  }
)

export const PreferSystemLibs = toggle(
  'preferSystemLibs',
  'systemLibsToggle',
  (t) => ({
    title: t('setting.preferSystemLibs', 'Prefer system libraries'),
    description: t(
      'setting.preferSystemLibs-description',
      'Use the libraries installed on your system instead of the bundled ones'
    ),
    info: t(
      'help.preferSystemLibs',
      'Custom Wine versions (Wine-GE, Wine-Lutris) are shipped with their library dependencies. By enabling this option, these shipped libraries will be ignored and Wine will load system libraries instead. Warning! Issues may occur if dependencies are not met.'
    )
  }),
  {
    when: ({ isLinux, wine }) =>
      isLinux &&
      wine.type !== 'proton' &&
      wine.type !== 'crossover' &&
      !wine.bin.startsWith('/usr')
  }
)

export const DisableUMU = toggle(
  'disableUMU',
  'disableUMU',
  (t) => ({
    title: t('setting.disableUMU', 'Disable umu'),
    description: t(
      'setting.disableUMU-description',
      'Launch Proton directly instead of going through the umu launcher'
    )
  }),
  { when: (state) => !state.isDefault && onProton(state) }
)

export const DisableProtonFixes = toggle(
  'disableProtonFixes',
  'disableProtonFixes',
  (t) => ({
    title: t('setting.disableProtonFixes', 'Disable UMU game fixes'),
    description: t(
      'setting.disableProtonFixes-description',
      'Skip umu-protonfixes for this game'
    ),
    info: t(
      'help.disableProtonFixes',
      'Use this when a Proton fix breaks the game. It only affects fixes applied by umu, not Proton itself.'
    )
  }),
  { when: onProton }
)

const PRIME_WIKI =
  'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/wiki/Hybrid-GPUs:-NVIDIA-Optimus-and-AMD-Dynamic-Switchable-Graphics'

const PrimeToggle = toggle('nvidiaPrime', 'nvidiaPrime', (t) => ({
  title: t(
    'setting.nvidiaprime.description',
    'PRIME render offload (NVIDIA Optimus / AMD switchable graphics)'
  ),
  description: t(
    'setting.nvidiaPrime.description',
    'Run the game on the dedicated NVIDIA GPU instead of the integrated one'
  ),
  info: (
    <>
      {t(
        'help.nvidiaprime.details',
        'Use dedicated graphics card to render game on multi-GPU systems. Only needed on gaming laptops or desktops that use a headless GPU for rendering (NVIDIA Optimus, AMD Dynamic Switchable Graphics)'
      )}
      <br />
      <br />
      <a
        className="underlined"
        href=""
        onClick={(event) => {
          event.preventDefault()
          window.api.openExternalUrl(PRIME_WIKI)
        }}
      >
        {t('help.nvidiaprime.link', 'Check more details in our wiki')}
      </a>
    </>
  )
}))

export const NvidiaPrime = () => {
  const { platform } = useContext(ContextProvider)
  const [nvidiaPrime] = useSetting('nvidiaPrime', false)
  const [gpus, setGpus] = useState(0)
  const isLinux = platform === 'linux'

  useEffect(() => {
    if (!isLinux) return
    void window.api.systemInfo.get().then((info) => setGpus(info.GPUs.length))
  }, [isLinux])

  return isLinux && (gpus > 1 || nvidiaPrime) ? <PrimeToggle /> : null
}
