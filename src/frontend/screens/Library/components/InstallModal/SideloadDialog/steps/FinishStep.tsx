import classNames from 'classnames'
import { CircleCheck, MonitorX } from 'lucide-react'
import {
  InstallPlatform,
  WineInstallation,
  ParsedProtonShorctut
} from 'common/types'
import {
  Alert,
  CachedImage,
  EmptyState,
  Icon,
  PathSelectionBox,
  TextInputField,
  ToggleSwitch
} from 'frontend/components/UI'
import Button from 'frontend/components/UI/Button'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import WindowsTarget from './WindowsTarget'

type Props = {
  setGameUrl: (val: string) => void
  gameUrl: string
  appPlatform: InstallPlatform
  setCustomUserAgent: (val: string) => void
  customUserAgent: string
  setLaunchFullScreen: (val: boolean) => void
  launchFullScreen: boolean
  winePrefix: string
  wineVersion?: WineInstallation
  setSelectedExe: (val: string) => void
  selectedExe: string
  fileFilters: (installPlatform: InstallPlatform) => Electron.FileFilter[]
  suggestTitle: (title: string) => void
  launcherMode?: boolean
  presetTitle?: string
}

export default function FinishStep({
  winePrefix,
  wineVersion,
  appPlatform,
  gameUrl,
  customUserAgent,
  launchFullScreen,
  selectedExe,
  setSelectedExe,
  setGameUrl,
  setCustomUserAgent,
  setLaunchFullScreen,
  fileFilters,
  suggestTitle,
  launcherMode = false,
  presetTitle
}: Props) {
  const { t } = useTranslation('gamepage')

  const [protonShortcuts, setProtonShortcuts] = useState<
    ParsedProtonShorctut[]
  >([])

  const showSideloadExe = appPlatform !== 'Browser'
  function handleGameUrl(url: string) {
    const [, scheme = 'https:', address] =
      /^(?:(https?:)\/*)?(.*)$/i.exec(url.trim()) ?? []
    setGameUrl(address ? `${scheme}//${address}` : '')
  }

  useEffect(() => {
    if (window.platform !== 'linux' || wineVersion?.type !== 'proton') return
    window.api
      .getProtonShortcuts(winePrefix)
      .then(setProtonShortcuts)
      .catch((error) => window.api.logError(`${error}`))
  }, [])

  return (
    <div className="sideloadFinish">
      {showSideloadExe && window.platform === 'win32' && !launcherMode && (
        <WindowsTarget
          target={selectedExe}
          setTarget={setSelectedExe}
          suggestTitle={suggestTitle}
        />
      )}
      {showSideloadExe && (window.platform !== 'win32' || launcherMode) && (
        <>
          {launcherMode && (
            <Alert variant="warning">
              {t('sideload.info.launcher-exe', { title: presetTitle ?? '' })}
            </Alert>
          )}

          {window.platform === 'linux' && appPlatform === 'Windows' && (
            <ProtonShorcutsSection
              protonShortcuts={protonShortcuts}
              selectedExe={selectedExe}
              setSelectedExe={setSelectedExe}
              launcherMode={launcherMode}
              launcherTitle={presetTitle}
            />
          )}

          <PathSelectionBox
            type="file"
            onPathChange={setSelectedExe}
            path={selectedExe}
            placeholder={
              launcherMode
                ? t('sideload.info.launcher-exe-placeholder')
                : t('sideload.info.exe')
            }
            pathDialogTitle={
              launcherMode
                ? t('box.sideload.launcher-exe')
                : t('box.sideload.exe')
            }
            pathDialogDefaultPath={winePrefix}
            pathDialogFilters={fileFilters(appPlatform)}
            htmlId="sideload-exe"
            label={
              launcherMode
                ? t('sideload.info.launcher-exe-label')
                : t('sideload.info.exe')
            }
            noDeleteButton
          />
        </>
      )}
      {!showSideloadExe && (
        <>
          <TextInputField
            label={t('sideload.info.broser')}
            placeholder={t('sideload.placeholder.url')}
            onChange={handleGameUrl}
            htmlId="sideload-game-url"
            value={gameUrl}
          />
          <TextInputField
            label={t('sideload.info.useragent')}
            placeholder={t('sideload.placeholder.useragent')}
            onChange={setCustomUserAgent}
            htmlId="sideload-user-agent"
            value={customUserAgent}
          />
          <ToggleSwitch
            htmlId="launch-fullscreen"
            value={launchFullScreen}
            handleChange={() => setLaunchFullScreen(!launchFullScreen)}
            title={t('sideload.info.fullscreen')}
          />
        </>
      )}
    </div>
  )
}

interface ProtonShorcutsSectionProps {
  protonShortcuts: ParsedProtonShorctut[]
  selectedExe: string
  setSelectedExe: (val: string) => void
  launcherMode?: boolean
  launcherTitle?: string
}

function ProtonShorcutsSection({
  protonShortcuts,
  selectedExe,
  setSelectedExe,
  launcherMode = false,
  launcherTitle
}: ProtonShorcutsSectionProps) {
  const { t } = useTranslation('gamepage')

  const isLauncherTile = ({ name }: ParsedProtonShorctut) =>
    name.localeCompare(launcherTitle ?? '', undefined, {
      sensitivity: 'base'
    }) === 0
  const hasLauncherTile = protonShortcuts.some(isLauncherTile)

  return (
    <>
      {!!protonShortcuts.length && (
        <h5 className="protonShortcutsTitle">
          {launcherMode
            ? t('sideload.info.launcher-shortcuts-title')
            : t('sideload.info.proton-shortcuts')}
        </h5>
      )}
      {launcherMode && (
        <p className="protonShortcutsHint">
          {t('sideload.info.launcher-shortcuts-hint', {
            title: launcherTitle ?? ''
          })}
        </p>
      )}
      <div className="proton-shortcuts">
        {!protonShortcuts.length && !selectedExe && (
          <EmptyState
            glyph={MonitorX}
            title={t('sideload.info.no-proton-shortcuts.title')}
            description={t('sideload.info.no-proton-shortcuts.subtitle')}
          />
        )}
        {protonShortcuts.map((shortcut) => {
          const isSelected = selectedExe === shortcut.executable
          const isGameExecutable =
            launcherMode && hasLauncherTile && !isLauncherTile(shortcut)

          return (
            <Button
              key={shortcut.name}
              variant="ghost"
              className={classNames('shortcutTile', {
                'shortcutTile--selected': isSelected,
                'shortcutTile--disabled': isGameExecutable
              })}
              disabled={isGameExecutable}
              onClick={() => setSelectedExe(shortcut.executable)}
            >
              {shortcut.icon && (
                <CachedImage
                  className="shortcutImage"
                  src={`file://${shortcut.icon}`}
                />
              )}
              <span className="shortcutName">{shortcut.name}</span>
              {isGameExecutable && (
                <span className="shortcutTag">
                  {t('sideload.info.game-executable')}
                </span>
              )}
              {isSelected && (
                <Icon
                  glyph={CircleCheck}
                  size="md"
                  className="shortcutSelectedIcon"
                />
              )}
            </Button>
          )
        })}
      </div>
    </>
  )
}
