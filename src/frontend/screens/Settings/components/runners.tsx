import {
  useEffect,
  useState,
  ChangeEvent,
  useContext,
  useCallback
} from 'react'
import { useTranslation } from 'react-i18next'
import { type TFunction } from 'i18next'
import {
  PathSelectionBox,
  ToggleSwitch,
  SelectField,
  Button
} from 'frontend/components/UI'
import useSetting from 'frontend/hooks/useSetting'
import SliderField from 'frontend/components/UI/SliderField'
import ContextProvider from 'frontend/state/ContextProvider'
import SettingsContext from '../SettingsContext'
import { hasHelp } from 'frontend/hooks/hasHelp'
import { MenuItem, SelectChangeEvent } from '@mui/material'
import {
  type SteamLinuxRuntimeSettings as Settings,
  type SteamWindowsRuntimeStatus
} from 'common/types/steam'
import { type WineInstallation } from 'common/types'

const altBinary = (
  setting: 'altLegendaryBin' | 'altGogdlBin' | 'altNileBin' | 'altAureliaBin',
  htmlId: string,
  getVersion: () => Promise<string>,
  texts: (t: TFunction) => {
    label: string
    placeholder: string
    pathDialogTitle: string
    version: string
  }
) =>
  function AltBinary() {
    const { t } = useTranslation()
    const [version, setVersion] = useState('')
    const [path, setPath] = useSetting(setting, '')
    const { version: versionLabel, ...labels } = texts(t)

    useEffect(() => {
      let timer: ReturnType<typeof setTimeout>
      void getVersion().then((found) => {
        if (found !== 'invalid') return setVersion(found)
        setVersion('Invalid')
        timer = setTimeout(() => {
          setPath('')
          setVersion('')
        }, 3000)
      })
      return () => clearTimeout(timer)
    }, [path])

    return (
      <PathSelectionBox
        htmlId={htmlId}
        type="file"
        onPathChange={setPath}
        path={path}
        afterInput={
          version ? (
            <span className="fieldCaption">
              <span className="fieldCaption__label">{versionLabel}</span>
              <span className="fieldCaption__value">{version}</span>
            </span>
          ) : undefined
        }
        {...labels}
      />
    )
  }

export const AltLegendaryBin = altBinary(
  'altLegendaryBin',
  'setting-alt-legendary',
  () => window.api.getLegendaryVersion(),
  (t) => ({
    label: t(
      'setting.alt-legendary-bin',
      'Choose an Alternative Legendary Binary  (needs restart)to use'
    ),
    placeholder: t(
      'placeholder.alt-legendary-bin',
      'Using built-in Legendary binary...'
    ),
    pathDialogTitle: t(
      'box.choose-legendary-binary',
      'Select Legendary Binary (needs restart)'
    ),
    version: t('other.legendary-version', 'Legendary version: ')
  })
)

export const AltGOGdlBin = altBinary(
  'altGogdlBin',
  'setting-alt-gogdl',
  () => window.api.getGogdlVersion(),
  (t) => ({
    label: t(
      'setting.alt-gogdl-bin',
      'Choose an Alternative GOGDL Binary to use (needs restart)'
    ),
    placeholder: t(
      'placeholder.alt-gogdl-bin',
      'Using built-in GOGDL binary...'
    ),
    pathDialogTitle: t(
      'box.choose-gogdl-binary',
      'Select GOGDL binary (needs restart)'
    ),
    version: t('other.gogdl-version', 'GOGDL version: ')
  })
)

export const AltNileBin = altBinary(
  'altNileBin',
  'setting-alt-nile',
  () => window.api.getNileVersion(),
  (t) => ({
    label: t(
      'setting.alt-nile-bin',
      'Choose an Alternative Nile Binary  (needs restart)to use'
    ),
    placeholder: t('placeholder.alt-nile-bin', 'Using built-in Nile binary...'),
    pathDialogTitle: t(
      'box.choose-nile-binary',
      'Select Nile Binary (needs restart)'
    ),
    version: t('other.nile-version', 'Nile version: ')
  })
)

export const AltAureliaBin = altBinary(
  'altAureliaBin',
  'setting-alt-aurelia',
  () => window.api.getAureliaVersion(),
  (t) => ({
    label: t(
      'setting.alt-aurelia-bin',
      'Choose an Alternative Aurelia Binary'
    ),
    placeholder: t(
      'placeholder.alt-aurelia-bin',
      'Using built-in Aurelia binary...'
    ),
    pathDialogTitle: t('box.choose-aurelia-binary', 'Select Aurelia binary'),
    version: t('other.aurelia-version', 'Aurelia Version: ')
  })
)

export const LegendaryApiTimeout = () => {
  const { t } = useTranslation()
  // 10 seconds is Legendary's own default
  const [apiTimeout, setApiTimeout] = useSetting('legendaryApiTimeout', 10)

  return (
    <SliderField
      htmlId="setting-legendary-api-timeout"
      value={apiTimeout}
      step={5}
      min={10}
      max={120}
      onChange={setApiTimeout}
      label={t('setting.legendary-api-timeout', 'Epic API timeout (seconds)')}
      description={t(
        'setting.legendary-api-timeout-description',
        "How long Legendary waits for Epic's servers before giving up. Increase it if loading your Epic library fails with a timeout error, which can happen with large libraries."
      )}
      marks={[
        { value: 10, label: '10 s' },
        { value: 120, label: '120 s' }
      ]}
    />
  )
}

export const EgsSettings = () => {
  const { t } = useTranslation()
  const [isSyncing, setIsSyncing] = useState(false)
  const { platform, refreshLibrary, showDialogModal } =
    useContext(ContextProvider)
  const [egsPath, setEgsPath] = useSetting('egsLinkedPath', '')

  function handleSync(
    path_or_change_event: string | ChangeEvent<HTMLInputElement>
  ) {
    setIsSyncing(true)
    let newPath: string
    if (typeof path_or_change_event === 'string') {
      // -> We're on macOS/Linux. "unlink" denotes that EGL sync should be
      //    turned off, any other value is treated as a path to the Wine prefix
      newPath = path_or_change_event || 'unlink'
    } else {
      // -> We're on Windows. "unlink" still means "turn EGL sync off",
      //    "windows" now means "turn EGL sync on"
      newPath = path_or_change_event.target.checked ? 'windows' : 'unlink'
    }
    window.api.egsSync(newPath).then((res) => {
      if (res === 'Error') {
        showDialogModal({
          showDialog: true,
          type: 'ERROR',
          message: t('box.sync.error'),
          title: t('box.error.title', 'Error')
        })
        setEgsPath('')
      } else {
        showDialogModal({
          showDialog: true,
          message:
            newPath === 'unlink' ? t('message.unsync') : t('message.sync'),
          title: 'EGS Sync'
        })
        setEgsPath(newPath === 'unlink' ? '' : newPath)
        refreshLibrary({ fullRefresh: true, runInBackground: false })
      }
      setIsSyncing(false)
    })
  }

  // On Windows, Legendary only needs to be told to enable EGL sync
  if (platform === 'win32') {
    return (
      <ToggleSwitch
        htmlId="syncToggle"
        value={egsPath}
        handleChange={handleSync}
        title={t('setting.egs-sync')}
        disabled={isSyncing}
      />
    )
  }

  // On macOS/Linux, we have to give Legendary the path to the Wineprefix
  // the EGL is installed in
  return (
    <>
      <PathSelectionBox
        type={'directory'}
        onPathChange={handleSync}
        path={egsPath}
        placeholder={t('placeholder.egs-prefix')}
        pathDialogTitle={t('box.choose-egs-prefix')}
        canEditPath={!isSyncing}
        label={t('setting.egs-sync')}
        info={t('help.general')}
        htmlId="set_epic_sync_path"
      />
    </>
  )
}

export const DefaultSteamPath = () => {
  const { t } = useTranslation()
  const { isDefault } = useContext(SettingsContext)
  const [defaultSteamPath, setDefaultSteamPath] = useSetting(
    'defaultSteamPath',
    ''
  )

  if (!isDefault) {
    return <></>
  }

  const helpContent = t(
    'help.steam_path.info',
    'This path lets Heroic determine what version of Proton Steam uses, for adding non-Steam games to Steam.'
  )

  hasHelp(
    'defaultSteamPath',
    t('setting.default-steam-path', 'Default Steam path'),
    <p>{helpContent}</p>
  )

  return (
    <PathSelectionBox
      type="directory"
      onPathChange={setDefaultSteamPath}
      path={defaultSteamPath}
      pathDialogTitle={t('box.default-steam-path', 'Steam path.')}
      pathDialogDefaultPath={defaultSteamPath}
      label={t('setting.default-steam-path', 'Default Steam path')}
      htmlId="default_steam_path"
      noDeleteButton
      info={helpContent}
    />
  )
}

const PRESETS = [0, 5, 10, 15, 30, 60, 120]
/** Select value: exit with Heroic. */
const WITH_HEROIC = 'heroic'

export const AureliaDaemonIdleTimeout = () => {
  const { t } = useTranslation()
  // Undefined: Aurelia lacks the option
  const [minutes, setMinutes] = useState<number>()
  // Undefined: Aurelia lacks --owner-pid
  const [withHeroic, setWithHeroic] = useState<boolean>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    void Promise.all([
      window.api.getAureliaIdleTimeout(),
      window.api.getAureliaExitWithHeroic()
    ]).then(([idle, linked]) => {
      if (!active) return
      setMinutes(idle)
      setWithHeroic(linked)
    })
    return () => {
      active = false
    }
  }, [])

  if (minutes === undefined) return <></>

  const handleChange = async (event: SelectChangeEvent) => {
    const previous = { minutes, withHeroic }
    const linked = event.target.value === WITH_HEROIC
    setSaving(true)
    try {
      if (withHeroic !== undefined) {
        setWithHeroic(await window.api.setAureliaExitWithHeroic(linked))
      }
      // Owner link overrides the timeout
      if (!linked) {
        const value = Number(event.target.value)
        setMinutes(value)
        setMinutes(await window.api.setAureliaIdleTimeout(value))
      }
    } catch (error) {
      window.api.logError(
        `Could not set the Aurelia idle timeout: ${String(error)}`
      )
      setMinutes(previous.minutes)
      setWithHeroic(previous.withHeroic)
    } finally {
      setSaving(false)
    }
  }

  // Keep CLI-set values selectable
  const options = PRESETS.includes(minutes)
    ? PRESETS
    : [...PRESETS, minutes].sort((a, b) => a - b)

  return (
    <SelectField
      htmlId="setting-aurelia-idle-timeout"
      label={t(
        'setting.aurelia-idle-timeout',
        'Stop the Steam background service after'
      )}
      info={t(
        'setting.aurelia-idle-timeout-description',
        'Aurelia\'s background service keeps your Steam session ready and exits once idle this long. It never stops in the middle of a download or a move. A running service follows a change within a minute. With "Heroic closes" it stops when Heroic exits.'
      )}
      value={withHeroic ? WITH_HEROIC : String(minutes)}
      disabled={saving}
      onChange={(event) => void handleChange(event)}
    >
      {withHeroic !== undefined && (
        <MenuItem value={WITH_HEROIC}>
          {t('setting.aurelia-idle-timeout-heroic', 'Heroic closes')}
        </MenuItem>
      )}
      {options.map((value) => (
        <MenuItem key={value} value={String(value)}>
          {value === 0
            ? t('setting.aurelia-idle-timeout-never', 'Never')
            : t('setting.aurelia-idle-timeout-minutes', '{{count}} minutes', {
                count: value
              })}
        </MenuItem>
      ))}
    </SelectField>
  )
}

/** Aurelia's global Steam Linux Runtime switches. */
export const SteamLinuxRuntimeSettings = () => {
  const { t } = useTranslation()
  const [settings, setSettings] = useState<Settings>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void window.api.getSteamLinuxRuntimeSettings().then(setSettings)
  }, [])

  // Older Aurelia has no runtime support
  if (!settings?.supported) {
    return <></>
  }

  const toggle = async (key: 'enabled' | 'autoInstall') => {
    setSaving(true)
    try {
      setSettings(
        await window.api.setSteamLinuxRuntimeSetting(key, !settings[key])
      )
    } catch (error) {
      window.api.logError(
        `Could not change the Steam Linux Runtime ${key} setting: ${String(error)}`
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <ToggleSwitch
        htmlId="steamLinuxRuntime"
        value={settings.enabled}
        disabled={saving}
        handleChange={() => void toggle('enabled')}
        title={t(
          'setting.steam_linux_runtime.enabled',
          'Run Steam games in the Steam Linux Runtime'
        )}
        description={t(
          'setting.steam_linux_runtime.enabled-description',
          'Like Steam: native games use the runtime Steam picks for them, Proton runs in the runtime it requires. Games can override this in their settings.'
        )}
      />
      <ToggleSwitch
        htmlId="steamLinuxRuntimeAutoInstall"
        value={settings.autoInstall}
        disabled={saving}
        handleChange={() => void toggle('autoInstall')}
        title={t(
          'setting.steam_linux_runtime.auto-install',
          'Download missing Steam Linux Runtimes before launching'
        )}
        description={t(
          'setting.steam_linux_runtime.auto-install-description',
          'When off, a game whose runtime is missing runs without it.'
        )}
      />
    </>
  )
}

// Gives Windows Steam 20 seconds to open its sign in window
export async function openWindowsSteam(): Promise<{
  error?: string
  running: boolean
}> {
  const result = await window.api.loginSteamWineRuntime()
  if (result.status === 'error') {
    return { error: result.error ?? '', running: false }
  }
  for (let attempt = 0; attempt < 20; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    if ((await window.api.getSteamRuntimeStatus()).running) {
      return { running: true }
    }
  }
  return { running: false }
}

export function WindowsSteamRuntime() {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const [status, setStatus] = useState<SteamWindowsRuntimeStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [wines, setWines] = useState<WineInstallation[]>([])

  const refresh = useCallback(async () => {
    setStatus(await window.api.getSteamRuntimeStatus())
  }, [])

  useEffect(() => {
    if (platform === 'darwin') void refresh()
  }, [platform, refresh])

  useEffect(() => {
    if (platform !== 'darwin') return
    void window.api
      .getAlternativeWine()
      .then(setWines)
      .catch(() => setWines([]))
  }, [platform])

  useEffect(() => {
    if (
      platform !== 'darwin' ||
      !status ||
      !status.supported ||
      !status.installed ||
      status.loggedIn ||
      status.savedLogin ||
      (!status.running && !signingIn)
    ) {
      return
    }
    const timer = setInterval(() => {
      void refresh()
    }, 3000)
    return () => clearInterval(timer)
  }, [platform, status, refresh, signingIn])

  if (platform !== 'darwin') return null

  const run = async (
    action: () => Promise<{ status: 'done' | 'error'; error?: string }>,
    done: string
  ) => {
    setBusy(true)
    setError('')
    setMessage('')
    const result = await action()
    setBusy(false)
    if (result.status === 'error') {
      setError(result.error ?? '')
    } else {
      setMessage(done)
    }
    await refresh()
  }

  const install = () =>
    run(
      () => window.api.installSteamWineRuntime(),
      t(
        'setting.windowsSteamRuntime.installDone',
        'Windows Steam installed. Sign in to it before launching.'
      )
    )

  const login = async () => {
    setSigningIn(true)
    setBusy(true)
    setError('')
    setMessage(
      t('setting.windowsSteamRuntime.opening', 'Opening Windows Steam…')
    )
    try {
      const { error, running } = await openWindowsSteam()
      if (error !== undefined) return setError(error)

      setMessage(
        running
          ? t(
              'setting.windowsSteamRuntime.loginOpened',
              'Sign in in the Windows Steam window. This page will update automatically.'
            )
          : t(
              'setting.windowsSteamRuntime.openingFailed',
              'Windows Steam did not open. Check the log and try again.'
            )
      )
      await refresh()
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : t(
              'setting.windowsSteamRuntime.openFailed',
              'Could not open Windows Steam.'
            )
      )
    } finally {
      setSigningIn(false)
      setBusy(false)
    }
  }

  const runnerOptions = wines.filter(
    (wine) =>
      wine.type !== 'toolkit' && !/game-porting-toolkit|gptk/i.test(wine.bin)
  )
  if (
    status?.runnerPath &&
    !runnerOptions.some((wine) => wine.bin === status.runnerPath)
  ) {
    runnerOptions.push({
      bin: status.runnerPath,
      name: status.runnerPath,
      type: 'wine'
    })
  }

  const setRunner = (bin: string) =>
    run(
      () => window.api.setSteamWineRunner(bin),
      t('setting.windowsSteamRuntime.runnerSaved', 'Wine version saved.')
    )

  const stop = () =>
    run(
      () => window.api.stopSteamWineRuntime(),
      t('setting.windowsSteamRuntime.stopped', 'Windows Steam stopped.')
    )

  const isSignedIn = status?.loggedIn || status?.savedLogin

  const getStatusText = () => {
    if (!status) {
      return t('setting.windowsSteamRuntime.checking', 'Checking…')
    }
    if (!status.supported) {
      return t(
        'setting.windowsSteamRuntime.unsupported',
        'This Aurelia version does not support Windows Steam.'
      )
    }
    if (!status.installed) {
      return t(
        'setting.windowsSteamRuntime.notInstalled',
        'Windows Steam is not installed. Install it to play Steam-DRM Windows games on macOS.'
      )
    }
    if (!status.runnerConfigured) {
      return t(
        'setting.windowsSteamRuntime.runnerMissing',
        'Choose a Wine version for Windows Steam.'
      )
    }
    if (isSignedIn) {
      return t('setting.windowsSteamRuntime.ready', 'Windows Steam is ready.')
    }
    return status.running
      ? t(
          'setting.windowsSteamRuntime.running',
          'Windows Steam is open. Sign in in that window.'
        )
      : t(
          'setting.windowsSteamRuntime.notSignedIn',
          'Windows Steam is installed but not signed in.'
        )
  }

  return (
    <div className="smallInputInfo">
      <p>
        {getStatusText()}
      </p>
      {status?.supported && (
        <>
          <SelectField
            htmlId="steamWineRunner"
            label={t(
              'setting.windowsSteamRuntime.wineVersion',
              'Wine version for Windows Steam'
            )}
            description={
              status.installed
                ? t(
                    'setting.windowsSteamRuntime.wineVersionInstalled',
                    'Changing this after installing Windows Steam may require reinstalling it.'
                  )
                : t(
                    'setting.windowsSteamRuntime.wineVersionDescription',
                    'Wine build used to install and run the Windows Steam client.'
                  )
            }
            value={status.runnerPath ?? ''}
            onChange={(event) => void setRunner(event.target.value)}
            disabled={busy}
          >
            <MenuItem value="">
              {t(
                'setting.windowsSteamRuntime.wineVersionAutomatic',
                'Automatic (recommended)'
              )}
            </MenuItem>
            {runnerOptions.map((wine) => (
              <MenuItem key={wine.bin} value={wine.bin}>
                {wine.name}
              </MenuItem>
            ))}
          </SelectField>
          {status.winePrefix && (
            <p>
              {t('setting.windowsSteamRuntime.prefix', 'Prefix: {{path}}', {
                path: status.winePrefix
              })}
            </p>
          )}
        </>
      )}
      {status?.supported && !status.installed && (
        <Button variant="secondary" disabled={busy} onClick={install}>
          {t('setting.windowsSteamRuntime.install', 'Install Windows Steam')}
        </Button>
      )}
      {status?.installed && !isSignedIn && !status.running && (
          <Button variant="secondary" disabled={busy} onClick={login}>
            {busy
              ? t(
                  'setting.windowsSteamRuntime.opening',
                  'Opening Windows Steam…'
                )
              : t(
                  'setting.windowsSteamRuntime.signIn',
                  'Sign in to Windows Steam'
                )}
          </Button>
        )}
      {status?.running && !isSignedIn && (
        <p>
          {t(
            'setting.windowsSteamRuntime.blackWindow',
            'If the Steam window stays black, stop Windows Steam and try again.'
          )}
        </p>
      )}
      {status?.running && (
        <Button variant="secondary" disabled={busy} onClick={stop}>
          {t('setting.windowsSteamRuntime.stop', 'Stop Windows Steam')}
        </Button>
      )}
      {message && <p>{message}</p>}
      {error && <p className="danger">{error}</p>}
    </div>
  )
}
