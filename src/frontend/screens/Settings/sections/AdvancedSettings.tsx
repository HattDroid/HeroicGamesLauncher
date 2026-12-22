import {
  ClearCache,
  CustomCSS,
  ExperimentalFeatures,
  ResetHeroic,
  SteamGridDbApiKey
} from '../components/general'
import {
  AllowInstallationBrokenAnticheat,
  DisableDiscounts,
  DisableGOGAffiliate,
  DisableHumbleAffiliate,
  DisableLogs,
  DownloadNoHTTPS,
  HideWindowOnProtocolLaunch
} from '../components/toggles'
import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import { Button, Icon, SettingRow, SettingsCard } from 'frontend/components/UI'
import {
  Bug,
  Check,
  Code2,
  Copy,
  Layers,
  RefreshCw,
  ShieldAlert,
  SquareCheck,
  SquareDashed,
  Terminal,
  Trash2,
  Upload,
  X,
  Download as DownloadIcon
} from 'lucide-react'

const EOS_OVERLAY = '98bc04bc842e4906993fd6d6644ffb8d'

function EosOverlay() {
  const { t } = useTranslation()
  const { libraryStatus, platform } = useContext(ContextProvider)
  const isWindows = platform === 'win32'

  const [installed, setInstalled] = useState(false)
  const [version, setVersion] = useState('')
  const [latestVersion, setLatestVersion] = useState('')
  const [isChecking, setIsChecking] = useState(false)
  const [isEnabled, setIsEnabled] = useState(false)
  // Installing or updating
  const [isBusy, setIsBusy] = useState(() =>
    libraryStatus.some(
      ({ appName, status }) =>
        appName === EOS_OVERLAY &&
        (status === 'installing' || status === 'updating')
    )
  )

  const loadStatus = async () => {
    const status = await window.api.getEosOverlayStatus()
    setInstalled(status.isInstalled)
    setVersion(status.version ?? '')
  }

  useEffect(() => {
    void loadStatus()
    void window.api.getLatestEosOverlayVersion().then(setLatestVersion)
    if (isWindows) void window.api.isEosOverlayEnabled().then(setIsEnabled)
  }, [])

  const checkForUpdates = async () => {
    setIsChecking(true)
    await window.api.updateEosOverlayInfo()
    setLatestVersion(await window.api.getLatestEosOverlayVersion())
    setIsChecking(false)
  }

  const install = async () => {
    setIsBusy(true)
    const error = await window.api.installEosOverlay()
    setIsBusy(false)
    if (installed) return loadStatus()

    setInstalled(!error)
    setIsEnabled(isWindows)
    await loadStatus()
    await checkForUpdates()
  }

  const remove = async () => {
    setInstalled(!(await window.api.removeEosOverlay()))
  }

  const cancel = () => {
    window.api.abort(EOS_OVERLAY)
    setIsBusy(false)
  }

  const toggle = async () => {
    if (isEnabled) {
      await window.api.disableEosOverlay('')
      setIsEnabled(false)
    } else {
      setIsEnabled((await window.api.enableEosOverlay('')).wasEnabled)
    }
  }

  const getText = () => {
    if (installed) {
      return isBusy
        ? t(
            'setting.eosOverlay.updating',
            'The EOS Overlay is being updated...'
          )
        : t('setting.eosOverlay.installed', 'The EOS overlay is installed')
    }
    return isBusy
      ? t(
          'setting.eosOverlay.installing',
          'The EOS overlay is being installed...'
        )
      : t(
          'setting.eosOverlay.notInstalled',
          'The EOS overlay is not installed'
        )
  }

  const canUpdate = version !== latestVersion && !isChecking

  return (
    <SettingsCard
      glyph={Layers}
      title={t('settings.section.eosOverlay', 'EOS Overlay')}
      description={t(
        'setting.eosOverlay.description',
        'Epic\u2019s in-game overlay, required by some Epic titles for friends and achievements'
      )}
    >
      <SettingRow
        label={getText()}
        description={
          installed && !isBusy
            ? `${t(
                'setting.eosOverlay.currentVersion',
                'Current version: {{version}}',
                { version }
              )} · ${t(
                'setting.eosOverlay.latestVersion',
                'Latest version: {{version}}',
                { version: latestVersion }
              )}`
            : undefined
        }
      >
        {installed && canUpdate && (
          <Button
            variant="primary"
            icon={<Icon glyph={Upload} size="md" />}
            onClick={install}
          >
            {isBusy
              ? t('setting.eosOverlay.updating', 'Updating...')
              : t('setting.eosOverlay.updateNow', 'Update')}
          </Button>
        )}
        {installed && !canUpdate && (
          <Button
            variant="primary"
            icon={<Icon glyph={RefreshCw} size="md" />}
            onClick={checkForUpdates}
          >
            {isChecking
              ? t(
                  'setting.eosOverlay.checkingForUpdates',
                  'Checking for updates...'
                )
              : t('setting.eosOverlay.checkForUpdates', 'Check for updates')}
          </Button>
        )}
        {installed && isWindows && (
          <Button
            variant={isEnabled ? 'dangerSubtle' : 'ghost'}
            icon={
              <Icon glyph={isEnabled ? SquareDashed : SquareCheck} size="md" />
            }
            onClick={toggle}
          >
            {isEnabled
              ? t('setting.eosOverlay.disable', 'Disable')
              : t('setting.eosOverlay.enable', 'Enable')}
          </Button>
        )}
        {installed && !isBusy && (
          <Button
            variant="dangerSubtle"
            icon={<Icon glyph={Trash2} size="md" />}
            onClick={remove}
          >
            {t('setting.eosOverlay.remove', 'Uninstall')}
          </Button>
        )}
        {!installed && !isBusy && (
          <Button
            variant="primary"
            icon={<Icon glyph={DownloadIcon} size="md" />}
            onClick={install}
          >
            {t('setting.eosOverlay.install', 'Install')}
          </Button>
        )}
        {isBusy && (
          <Button
            variant="dangerSubtle"
            icon={<Icon glyph={X} size="md" />}
            onClick={cancel}
          >
            {t('setting.eosOverlay.cancelInstall', 'Cancel')}
          </Button>
        )}
      </SettingRow>
    </SettingsCard>
  )
}

interface Props {
  copiedToClipboard: boolean
  onCopySettings: () => void
}

export default function AdvancedSetting({
  copiedToClipboard,
  onCopySettings
}: Props) {
  const { t } = useTranslation()

  return (
    <div className="settingsSections">
      <SettingsCard
        glyph={Code2}
        title={t('settings.section.integrations', 'Integrations')}
      >
        <SteamGridDbApiKey />
      </SettingsCard>

      <SettingsCard
        glyph={ShieldAlert}
        title={t('settings.section.behaviour', 'Behaviour')}
      >
        <DownloadNoHTTPS />
        <DisableLogs />
        <DisableDiscounts />
        <DisableGOGAffiliate />
        <DisableHumbleAffiliate />
        <AllowInstallationBrokenAnticheat />
        <HideWindowOnProtocolLaunch />
      </SettingsCard>

      <EosOverlay />

      <SettingsCard
        glyph={Bug}
        title={t('settings.section.experimental', 'Experimental features')}
      >
        <ExperimentalFeatures />
      </SettingsCard>

      <SettingsCard
        glyph={Terminal}
        title={t('settings.section.maintenance', 'Customisation & maintenance')}
      >
        <CustomCSS />
        <SettingRow
          label={t(
            'settings.copyToClipboard',
            'Copy all settings to clipboard'
          )}
          description={t(
            'settings.copySettings.description',
            'Save the current Heroic configuration as JSON to the clipboard.'
          )}
        >
          <Button
            variant={copiedToClipboard ? 'primary' : 'ghost'}
            size="sm"
            icon={<Icon glyph={copiedToClipboard ? Check : Copy} size="md" />}
            onClick={onCopySettings}
          >
            {copiedToClipboard
              ? t('settings.copiedToClipboard', 'Copied to clipboard!')
              : t('settings.copySettings.button', 'Copy')}
          </Button>
        </SettingRow>
        <ClearCache />
        <ResetHeroic />
      </SettingsCard>
    </div>
  )
}
