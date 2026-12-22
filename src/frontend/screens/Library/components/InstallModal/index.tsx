import { faApple, faLinux, faWindows } from '@fortawesome/free-brands-svg-icons'
import { IconDefinition, faGlobe } from '@fortawesome/free-solid-svg-icons'

import { useContext, useEffect, useRef, useState } from 'react'

import ContextProvider from 'frontend/state/ContextProvider'
import {
  GameInfo,
  InstallPlatform,
  Runner,
  WineInstallation
} from 'common/types'
import {
  getSideloadPresetPlatform,
  type SideloadPreset,
  type SideloadPresetPlatform
} from 'common/sideload_presets'
import { Modal } from 'frontend/components/UI/Modal'

import './index.scss'

import DownloadDialog from './DownloadDialog'
import ImportDialog from './ImportDialog'
import PresetPicker, { askToLeaveInstaller } from './PresetPicker'
import SideloadDialog from './SideloadDialog'
import WineSelector from './WineSelector'
import { isWineVersionListed } from './WineSelector/selectDefaultWineVersion'
import { Alert, SelectField } from 'frontend/components/UI'
import { useTranslation } from 'react-i18next'
import ThirdPartyDialog from './ThirdPartyDialog'
import { Box, MenuItem, SvgIcon } from '@mui/material'
import {
  closeInstallGameModal,
  useInstallGameModal
} from 'frontend/state/InstallGameModal'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

type Props = {
  appName: string
  runner: Runner
  gameInfo?: GameInfo | null
}

export type AvailablePlatforms = {
  name: string
  available: boolean
  value: InstallPlatform
  icon: IconDefinition
}[]

function InstallModal({ appName, runner, gameInfo = null }: Props) {
  const { platform, isLinuxArm, showDialogModal } = useContext(ContextProvider)
  const { t, i18n } = useTranslation('gamepage')
  const { action = 'install' } = useInstallGameModal()

  const [winePrefix, setWinePrefix] = useState('...')
  const [wineVersion, setWineVersion] = useState<WineInstallation>()
  const [wineVersionList, setWineVersionList] = useState<WineInstallation[]>([])
  const [userPickedWineVersion, setUserPickedWineVersion] = useState(false)
  const [useSharedPrefix, setUseSharedPrefix] = useState(false)
  const [crossoverBottle, setCrossoverBottle] = useState('')
  const [sideloadTitle, setSideloadTitle] = useState(
    t('sideload.field.title', 'Title')
  )
  const [preset, setPreset] = useState<SideloadPreset>()
  const [customFlow, setCustomFlow] = useState(false)
  const [presetBusy, setPresetBusy] = useState(false)

  const [steamPlatforms, setSteamPlatforms] = useState<
    InstallPlatform[] | null
  >(null)

  useEffect(() => {
    if (runner !== 'steam') {
      return
    }
    let active = true
    window.api
      .getExtraInfo(appName, runner, i18n.language)
      .then((info) => {
        if (active && info?.platforms) {
          setSteamPlatforms(info.platforms)
        }
      })
      .catch(() => {
        // Falls back to Windows for Proton
      })
    return () => {
      active = false
    }
  }, [appName, runner, i18n.language])

  // Only Steam has to be asked
  const isNative = (name: InstallPlatform, stored?: boolean) =>
    runner === 'steam' ? !!steamPlatforms?.includes(name) : !!stored
  const isLinuxNative = isNative('linux', gameInfo?.is_linux_native)
  const isMacNative = isNative('Mac', gameInfo?.is_mac_native)

  const isMac = platform === 'darwin'
  const isWin = platform === 'win32'
  const isLinux = platform === 'linux'
  const isSideload = runner === 'sideload'
  // Sideloaded entries carry their own platform; the edit flow must start from
  // it instead of the install defaults (which pick Windows on Linux).
  const sideloadedPlatform =
    isSideload && appName ? gameInfo?.install?.platform : undefined

  const platforms: AvailablePlatforms = [
    {
      name: 'Linux',
      available: isLinux && (isSideload || isLinuxNative),
      value: 'linux',
      icon: faLinux
    },
    {
      name: 'macOS',
      available: isMac && (isSideload || isMacNative),
      value: 'Mac',
      icon: faApple
    },
    {
      name: 'Windows',
      available: true,
      value: 'Windows',
      icon: faWindows
    },
    {
      name: 'Browser',
      available: isSideload,
      value: 'Browser',
      icon: faGlobe
    }
  ]

  const sideloadedPlatforms = platforms.filter(
    (p) => p.value === sideloadedPlatform
  )
  // While editing, the platform cannot be changed, so only the platform the
  // entry was added with is listed.
  const availablePlatforms: AvailablePlatforms = sideloadedPlatforms.length
    ? sideloadedPlatforms
    : platforms.filter((p) => p.available)

  const getDefaultplatform = (): InstallPlatform => {
    if (sideloadedPlatform) return sideloadedPlatform
    if (isMac && isMacNative) return 'Mac'
    // When a game has a Linux upload, prefer it on Linux. Windows stays
    // selectable through Wine, like other stores' Windows default.
    // Skip ARM: Linux uploads are x86_64 and need FEX/box64 there.
    if (isLinux && !isLinuxArm && isLinuxNative) return 'linux'
    return 'Windows'
  }

  const [platformToInstall, setPlatformToInstall] =
    useState<InstallPlatform>(getDefaultplatform())

  const userPickedPlatform = useRef(false)
  useEffect(() => {
    if (runner === 'steam' && steamPlatforms && !userPickedPlatform.current) {
      setPlatformToInstall(getDefaultplatform())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steamPlatforms, runner])

  const hasWine =
    platformToInstall === 'Windows' && !isWin && (runner !== 'steam' || isMac)

  const wineSelectionValid =
    !hasWine || isWineVersionListed(wineVersion, wineVersionList)

  useEffect(() => {
    if (!hasWine) return
    void window.api.getAlternativeWine().then((versions) => {
      setWineVersionList(versions)
      setWineVersion((current) =>
        isWineVersionListed(current, versions) ? current : undefined
      )
    })
  }, [hasWine])

  function renderPlatformSelection() {
    const showPlatformSelection =
      availablePlatforms.length > 1 || Boolean(sideloadedPlatform)

    if (!showPlatformSelection) {
      return null
    }
    const disabledPlatformSelection = Boolean(runner === 'sideload' && appName)
    const showArmWarning =
      isLinuxArm && !isSideload && platformToInstall === 'linux'
    return (
      <>
        <SelectField
          label={`${t('game.platform', 'Select Platform Version to Install')}:`}
          htmlId="platformPick"
          value={platformToInstall}
          disabled={disabledPlatformSelection}
          onChange={(e) => {
            userPickedPlatform.current = true
            setPlatformToInstall(e.target.value as InstallPlatform)
          }}
        >
          {availablePlatforms.map((p, i) => (
            <MenuItem value={p.value} key={i}>
              <Box sx={{ display: 'flex', placeItems: 'center' }}>
                <SvgIcon sx={{ marginInlineEnd: 1 }}>
                  <FontAwesomeIcon icon={p.icon} />
                </SvgIcon>
                {p.name}
              </Box>
            </MenuItem>
          ))}
        </SelectField>
        {showArmWarning && (
          <Alert variant="warning">
            {t(
              'install.linux-arm-native-warning',
              'Native Linux games are built for x86_64 and need an emulator like FEX to run on ARM. Installing the Windows version is recommended.'
            )}
          </Alert>
        )}
      </>
    )
  }

  const showDownloadDialog = !isSideload && gameInfo
  const isThirdPartyManagedApp = gameInfo && !!gameInfo.thirdPartyManagedApp
  const isImportMode = action === 'import'

  const closeModal = () => {
    if (presetBusy) {
      askToLeaveInstaller(t, showDialogModal, closeInstallGameModal)
    } else {
      closeInstallGameModal()
    }
  }

  const showPresetPicker =
    isSideload && !appName && !preset && !customFlow && !isImportMode

  const handlePresetSelect = (selectedPreset: SideloadPreset) => {
    setPresetBusy(false)
    setPreset(selectedPreset)
    setSideloadTitle(selectedPreset.title)
    setPlatformToInstall(getSideloadPresetPlatform(selectedPreset))
  }

  const handleBackToPresets = () => {
    setPresetBusy(false)
    setPreset(undefined)
    setCustomFlow(false)
    setSideloadTitle(t('sideload.field.title', 'Title'))
    setPlatformToInstall(getDefaultplatform())
    setWineVersion(undefined)
    setWinePrefix('...')
    setCrossoverBottle('')
  }
  const isDownloadDialog =
    showDownloadDialog && !isThirdPartyManagedApp && !isImportMode
  const title = isSideload ? sideloadTitle : gameInfo?.title

  const platformSelection = renderPlatformSelection()
  const wineSelector = hasWine ? (
    <WineSelector
      appName={appName}
      winePrefix={winePrefix}
      wineVersion={wineVersion}
      wineVersionList={wineVersionList}
      title={title}
      setWinePrefix={setWinePrefix}
      setWineVersion={setWineVersion}
      crossoverBottle={crossoverBottle}
      setCrossoverBottle={setCrossoverBottle}
      userPickedWineVersion={userPickedWineVersion}
      onWineVersionPicked={() => setUserPickedWineVersion(true)}
      useSharedPrefix={useSharedPrefix}
      setUseSharedPrefix={setUseSharedPrefix}
      initiallyOpen={!!isThirdPartyManagedApp}
      noDetails={!isThirdPartyManagedApp && !isImportMode}
      preferredWineType={
        preset?.launcher?.preferredWineType?.[
          platform as SideloadPresetPlatform
        ]
      }
    />
  ) : null

  const shared = {
    appName,
    winePrefix,
    wineVersion,
    crossoverBottle,
    availablePlatforms,
    platformToInstall,
    backdropClick: closeModal
  }

  const renderDialog = () => {
    if (showPresetPicker) {
      return (
        <PresetPicker
          platform={platform as SideloadPresetPlatform}
          onSelectPreset={handlePresetSelect}
          onCustom={() => setCustomFlow(true)}
        />
      )
    }
    if (gameInfo && (isThirdPartyManagedApp || (isImportMode && !isSideload))) {
      const Dialog = isThirdPartyManagedApp ? ThirdPartyDialog : ImportDialog
      return (
        <Dialog {...shared} runner={runner} gameInfo={gameInfo}>
          {platformSelection}
          {wineSelector}
        </Dialog>
      )
    }
    if (gameInfo && !isSideload) {
      return (
        <DownloadDialog
          {...shared}
          runner={runner}
          gameInfo={gameInfo}
          wineSelectionValid={wineSelectionValid}
          setPlatformToInstall={setPlatformToInstall}
          platformSelection={platformSelection}
          wineSelector={wineSelector}
        />
      )
    }
    return (
      <SideloadDialog
        {...shared}
        title={sideloadTitle}
        setTitle={setSideloadTitle}
        wineSelectionValid={wineSelectionValid}
        platformSelection={platformSelection}
        wineSelector={wineSelector}
        preset={preset}
        onBackToPresets={preset ? handleBackToPresets : undefined}
        onPresetBusyChange={setPresetBusy}
      />
    )
  }

  return (
    <div className="InstallModal">
      <Modal
        onClose={closeModal}
        showCloseButton
        size={isDownloadDialog ? 'md' : 'lg'}
        className="InstallModal__dialog"
      >
        {renderDialog()}
      </Modal>
    </div>
  )
}

export function InstallGameWrapper() {
  const installGameModalState = useInstallGameModal()

  if (!installGameModalState.isOpen) {
    return <></>
  }

  return (
    <InstallModal
      appName={installGameModalState.appName!}
      runner={installGameModalState.runner!}
      gameInfo={installGameModalState.gameInfo}
    />
  )
}
