import './index.scss'
import short from 'short-uuid'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  InstallPlatform,
  WineInstallation,
  GameInfo,
  GameSettings,
  EnviromentVariable
} from 'common/types'
import {
  getSideloadPresetAppName,
  getSideloadPresetText,
  type SideloadPreset,
  type SideloadPresetPlatform
} from 'common/sideload_presets'
import { ModalContent, ModalFooter } from 'frontend/components/UI/Modal'
import Button from 'frontend/components/UI/Button'
import {
  Alert,
  Stepper,
  StepperStep,
  ToggleSwitch
} from 'frontend/components/UI'
import { getGameInfo, getGameSettings, writeConfig } from 'frontend/helpers'
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { AvailablePlatforms } from '..'
import fallbackImage from 'frontend/assets/heroic_card.jpg'
import ContextProvider from 'frontend/state/ContextProvider'
import MetadataStep from './steps/MetadataStep'
import InstallationStep from './steps/InstallationStep'
import FinishStep from './steps/FinishStep'
import ImagesStep from './steps/ImagesStep'
import PresetInstallStep, {
  type PresetInstallPhase
} from './steps/PresetInstallStep'
import { askToLeaveInstaller } from '../PresetPicker'
import SideloadAdvanced from '../SideloadAdvanced'
import Winetricks from 'frontend/components/UI/Winetricks'

type Props = {
  availablePlatforms: AvailablePlatforms
  winePrefix: string
  crossoverBottle: string
  wineVersion: WineInstallation | undefined
  wineSelectionValid: boolean
  platformToInstall: InstallPlatform
  platformSelection: React.ReactNode
  wineSelector?: React.ReactNode
  backdropClick: () => void
  appName?: string
  title: string
  setTitle: (title: string) => void
  preset?: SideloadPreset
  onBackToPresets?: () => void
  onPresetBusyChange?: (busy: boolean) => void
}

type SupportedSteps = 'meta' | 'images' | 'compat' | 'install' | 'finish'

const ALL_FILES = { name: 'All', extensions: ['*'] }
const OTHER_BINARIES = {
  name: 'Other Binaries',
  extensions: ['sh', 'py', 'bin']
}

function fileFilters(platform: InstallPlatform) {
  switch (platform) {
    case 'Windows':
    case 'windows':
    case 'Win32':
      return [
        { name: 'Executables', extensions: ['exe', 'msi'] },
        { name: 'Scripts', extensions: ['bat'] },
        ALL_FILES
      ]
    case 'linux':
      return [
        { name: 'AppImages', extensions: ['AppImage'] },
        OTHER_BINARIES,
        ALL_FILES
      ]
    case 'osx':
    case 'Mac':
      return [{ name: 'Apps', extensions: ['App'] }, OTHER_BINARIES, ALL_FILES]
    default:
      return []
  }
}

export default function SideloadDialog({
  availablePlatforms,
  backdropClick,
  winePrefix,
  crossoverBottle,
  wineVersion,
  wineSelectionValid,
  platformToInstall,
  platformSelection,
  wineSelector,
  appName,
  title,
  setTitle,
  preset,
  onBackToPresets,
  onPresetBusyChange
}: Props) {
  const { t } = useTranslation('gamepage')
  const navigate = useNavigate()
  const [activeStep, setActiveStep] = useState(0)
  const [selectedExe, setSelectedExe] = useState('')
  const [gameUrl, setGameUrl] = useState('')
  const [customUserAgent, setCustomUserAgent] = useState('')
  const [launchFullScreen, setLaunchFullScreen] = useState(false)
  const [imageUrl, setImageUrl] = useState('')
  const [heroUrl, setHeroUrl] = useState('')
  const [app_name, setApp_name] = useState(
    preset ? getSideloadPresetAppName(preset) : (appName ?? '')
  )
  const [runningSetup, setRunningSetup] = useState(false)
  const [gameInfo, setGameInfo] = useState<Partial<GameInfo>>({})
  const [addingApp, setAddingApp] = useState(false)
  const [hasSgdbKey, setHasSgdbKey] = useState(false)
  const [environmentOptions, setEnvironmentOptions] = useState<
    EnviromentVariable[]
  >([])
  const [umuGameId, setUmuGameId] = useState('')
  const [winetricksOpen, setWinetricksOpen] = useState(false)
  const [presetPhase, setPresetPhase] = useState<PresetInstallPhase>('idle')
  const [installSilently, setInstallSilently] = useState(true)
  const [presetDownloadProgress, setPresetDownloadProgress] = useState(0)
  const [presetError, setPresetError] = useState('')
  const editMode = Boolean(appName)
  // An edit keeps the Wine setup the app was added with, and the dialog has no
  // Wine selector for it, so the pick made during an install is not required.
  const wineReady = editMode || wineSelectionValid
  const presetStarted = useRef(false)
  const presetRunId = useRef(0)
  const installSubmitted = useRef(false)

  const { platform, showDialogModal } = useContext(ContextProvider)

  const appPlatform = gameInfo.install?.platform || platformToInstall
  const activePresetId = preset?.id
  const presetText = preset ? getSideloadPresetText(t, preset) : undefined

  // Only write per-game values the user explicitly set. Empty values must
  // inherit the global configuration instead of freezing it.
  const perGameSettings = {
    winePrefix,
    wineVersion,
    wineCrossoverBottle: crossoverBottle,
    ...(environmentOptions.length
      ? { enviromentOptions: environmentOptions }
      : {}),
    ...(umuGameId.trim() ? { umuGameId } : {})
  }

  /** Stores the Wine setup and returns all settings to run something with */
  const saveSettings = async () => {
    const settings = await getGameSettings(app_name, 'sideload')
    if (!settings) return
    const own = {
      ...perGameSettings,
      wineVersion: wineVersion || settings.wineVersion
    }
    const config: Partial<GameSettings> = { ...settings }
    delete config.enviromentOptions
    delete config.umuGameId
    await writeConfig({ appName: app_name, config: { ...config, ...own } })
    return { ...settings, ...own }
  }

  useEffect(() => {
    void window.api.steamgriddb.hasApiKey().then(setHasSgdbKey)

    if (appName) {
      void getGameInfo(appName, 'sideload').then((info) => {
        if (!info || info.runner !== 'sideload') {
          return
        }
        setGameInfo(info)
        const {
          art_cover,
          art_square,
          install: { executable, platform },
          title,
          browserUrl,
          customUserAgent,
          launchFullScreen
        } = info

        if (executable && platform) {
          setSelectedExe(executable)
        }

        if (browserUrl) {
          setGameUrl(browserUrl)
        }

        if (customUserAgent) {
          setCustomUserAgent(customUserAgent)
        }

        if (launchFullScreen !== undefined) {
          setLaunchFullScreen(launchFullScreen)
        }

        setTitle(title)
        setImageUrl(art_square || '')
        setHeroUrl(art_cover && art_cover !== art_square ? art_cover : '')
      })
      return
    }

    if (preset) {
      setApp_name(getSideloadPresetAppName(preset))
      if (preset.web) {
        setGameUrl(preset.web.url)
        setCustomUserAgent(preset.web.userAgent ?? '')
        setLaunchFullScreen(preset.web.launchFullScreen ?? false)
      }
      return
    }

    setApp_name(short.generate().toString())
    // Only run on mount: the dialog is remounted for every new app/preset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!activePresetId || appName) {
      return
    }

    let active = true
    window.api
      .getSideloadPresetArtwork(activePresetId)
      .then(({ square, hero }) => {
        if (!active) {
          return
        }
        setImageUrl(square)
        setHeroUrl(hero)
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [activePresetId, appName])

  useEffect(() => {
    if (!activePresetId) {
      return
    }

    return window.api.onPresetDownloadProgress((_, { presetId, progress }) => {
      if (presetId === activePresetId) {
        setPresetDownloadProgress(progress)
      }
    })
  }, [activePresetId])

  useEffect(
    () => () => {
      // Invalidate any download/install chain that is still in flight when
      // the dialog closes.
      presetRunId.current++
    },
    []
  )

  async function handleInstall(): Promise<void> {
    if (addingApp || installSubmitted.current) return
    if (!wineReady) return

    installSubmitted.current = true
    setAddingApp(true)
    window.api.addNewApp({
      runner: 'sideload',
      app_name,
      title,
      install: {
        executable: selectedExe,
        platform: gameInfo.install?.platform ?? platformToInstall
      },
      art_cover: heroUrl || imageUrl || fallbackImage,
      is_installed: true,
      art_square: imageUrl || heroUrl || fallbackImage,
      canRunOffline: true,
      browserUrl: gameUrl,
      customUserAgent,
      launchFullScreen,
      presetId: preset?.id
    })

    if (!editMode) {
      await window.api.writeConfig({
        appName: app_name,
        config: perGameSettings
      })
    }

    setAddingApp(false)

    const openGamePage = async (state: object = {}) => {
      const info = await window.api.getGameInfo(app_name, 'sideload')
      if (info) {
        void navigate(`/gamepage/sideload/${app_name}`, {
          state: { gameInfo: info, ...state }
        })
      }
    }

    // When a launcher preset is added, check right away whether the prefix
    // already contains games. If it does, take the user to the launcher page
    // with the scan dialog open; if not, just close without an empty dialog.
    const isLauncher = !editMode && preset?.kind === 'launcher'
    try {
      const hasGames =
        isLauncher &&
        !!(await window.api.scanSideloadPresetGames(preset.id)).games.length
      backdropClick()
      if (hasGames) await openGamePage({ autoScanGames: true })
      else if (!editMode && !preset) await openGamePage()
    } catch (error) {
      window.api.logError(String(error))
      if (isLauncher) backdropClick()
    }
  }

  const handleRunExe = async () => {
    const path = await window.api.openDialog({
      buttonLabel: t('box.select.button', 'Select'),
      properties: ['openFile'],
      title: t('box.runexe.title', 'Select EXE to Run'),
      filters: fileFilters(appPlatform)
    })
    if (!path) return
    setRunningSetup(true)
    try {
      const gameSettings = await saveSettings()
      if (!gameSettings) return
      await window.api.runWineCommand({
        commandParts: [path],
        wait: true,
        protonVerb: 'run',
        gameSettings,
        logToApp: { appName: app_name, runner: 'sideload' }
      })
      handleNextStepClick()
    } catch (error) {
      console.log('finished with error', error)
    } finally {
      setRunningSetup(false)
    }
  }

  async function detectAndContinue() {
    if (!preset) {
      return
    }

    setPresetPhase('detecting')
    const executable = await window.api.detectSideloadPresetExecutable(
      preset.id
    )

    if (executable) {
      setSelectedExe(executable)
      setPresetPhase('done')
      goToStep('finish')
      return
    }

    setPresetError('not-found')
    setPresetPhase('error')
  }

  async function startPresetInstall(silent = installSilently) {
    if (!preset?.launcher) {
      return
    }
    presetStarted.current = true
    const runId = ++presetRunId.current
    const isStale = () => presetRunId.current !== runId
    setPresetError('')
    setPresetDownloadProgress(0)
    setPresetPhase('downloading')
    try {
      await window.api.downloadSideloadPresetInstaller(preset.id)
      if (isStale()) return

      // Windows installers run natively, so no Wine settings are needed there.
      if (platform !== 'win32' && !(await saveSettings())) {
        throw new Error('Missing game settings')
      }
      if (isStale()) return

      setPresetPhase('running')
      const result = await window.api.runSideloadPresetInstaller(
        preset.id,
        silent
      )
      if (isStale()) return
      if (result.status === 'error') {
        throw new Error(result.error ?? 'installer-failed')
      }
      await detectAndContinue()
    } catch (error) {
      if (isStale()) return
      setPresetError(String(error))
      setPresetPhase('error')
    }
  }

  function handlePresetContinue() {
    presetRunId.current++
    void detectAndContinue()
  }

  function handlePresetRetryInteractive() {
    setInstallSilently(false)
    void startPresetInstall(false)
  }

  async function handleOpenWinetricks() {
    if (app_name && (await saveSettings())) setWinetricksOpen(true)
  }

  function platformIcon() {
    const icon = availablePlatforms.find((p) => p.value === appPlatform)?.icon

    if (!icon) {
      return null
    }

    return (
      <FontAwesomeIcon className="InstallModal__platformIcon" icon={icon} />
    )
  }

  const shouldShowRunExe = platform !== 'win32' && appPlatform === 'Windows'

  const stepInfo: Record<SupportedSteps, StepperStep> = {
    meta: {
      title: t('sideload.step.meta', 'Metadata'),
      description: t('sideload.step.meta-desc', 'Name and platform')
    },
    images: {
      title: t('sideload.step.images', 'Images'),
      description: t('sideload.step.images-desc', 'Cover and hero art')
    },
    compat: {
      title: t('sideload.step.compat', 'Compatibility'),
      description: t('sideload.step.compat-desc', 'Wine / Proton setup')
    },
    install: {
      title: t('sideload.step.install', 'Installation'),
      description: t('sideload.step.install-desc', 'Run the installer')
    },
    finish: {
      title: t('sideload.step.finish', 'Finish'),
      description: t('sideload.step.finish-desc', 'Executable and options')
    }
  }

  const presetStepInfo: Record<SupportedSteps, StepperStep> = {
    ...stepInfo,
    compat: {
      title:
        platform === 'win32'
          ? t('sideload.presets.step.install-options', 'Installation options')
          : t('sideload.presets.step.setup', 'Setup'),
      description:
        platform === 'win32'
          ? t(
              'sideload.presets.step.install-options-desc',
              'Silent installation'
            )
          : t('sideload.presets.step.setup-desc', 'Wine prefix and version')
    },
    install: {
      title: t('sideload.presets.step.install', 'Installation'),
      description: t(
        'sideload.presets.step.install-desc',
        'Download and run the installer'
      )
    },
    finish: {
      title: t('sideload.presets.step.options', 'Options'),
      description: t(
        'sideload.presets.step.options-desc',
        'Executable and launch options'
      )
    }
  }

  const flowSteps = useMemo<SupportedSteps[]>(() => {
    if (preset) {
      if (preset.kind !== 'launcher') return ['finish']
      return platform !== 'win32' || preset.launcher?.installer.silentArgs
        ? ['compat', 'install', 'finish']
        : ['install', 'finish']
    }
    return !editMode && shouldShowRunExe
      ? ['meta', 'images', 'compat', 'install', 'finish']
      : ['meta', 'images', 'finish']
  }, [preset, platform, editMode, shouldShowRunExe])

  useEffect(() => {
    if (flowSteps[activeStep] === 'install' && !presetStarted.current) {
      void startPresetInstall()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStep, flowSteps, preset])

  const lastStepIndex = flowSteps.length - 1

  function goToStep(step: SupportedSteps) {
    const index = flowSteps.indexOf(step)
    if (index !== -1) {
      setActiveStep(index)
    }
  }

  function handlePreviousStepClick() {
    setActiveStep(Math.max(activeStep - 1, 0))
  }

  function handleNextStepClick() {
    if (activeStep === lastStepIndex) {
      void handleInstall()
      return
    }
    setActiveStep(Math.min(activeStep + 1, lastStepIndex))
  }

  function renderDialogContent(step: SupportedSteps) {
    switch (step) {
      case 'meta':
        return (
          <MetadataStep
            title={title}
            setTitle={setTitle}
            platformSelection={platformSelection}
          />
        )
      case 'images':
        return (
          <ImagesStep
            title={title}
            backdropClick={backdropClick}
            imageUrl={imageUrl}
            setImageUrl={setImageUrl}
            heroUrl={heroUrl}
            setHeroUrl={setHeroUrl}
            hasSgdbKey={hasSgdbKey}
          />
        )
      case 'compat':
        return (
          <div className="sideloadCompatForm">
            {preset?.requiresCrossover?.includes(
              platform as SideloadPresetPlatform
            ) && (
              <Alert variant="warning" className="sideloadPresetNote">
                {t(
                  'sideload.presets.macos-requires-crossover',
                  'macOS: this launcher needs the commercial CrossOver version. Free Wine builds can install it, but its window does not open.'
                )}
              </Alert>
            )}
            {preset?.launcher?.installer.silentArgs && (
              <ToggleSwitch
                htmlId="sideload-silent-install"
                title={t(
                  'sideload.presets.silent-install.title',
                  'Silent installation'
                )}
                description={t(
                  'sideload.presets.silent-install.description',
                  'Run the installer without showing its window. Turn this off if the silent install fails.'
                )}
                value={installSilently}
                handleChange={() => setInstallSilently(!installSilently)}
              />
            )}
            {platform !== 'win32' && (
              <>
                {wineSelector}
                <SideloadAdvanced
                  canRunWinetricks={Boolean(
                    wineVersion && winePrefix && winePrefix !== '...'
                  )}
                  onOpenWinetricks={() => void handleOpenWinetricks()}
                  environmentOptions={environmentOptions}
                  onEnvironmentOptionsChange={setEnvironmentOptions}
                  umuGameId={umuGameId}
                  onUmuGameIdChange={setUmuGameId}
                  showUmuOptions={
                    platform === 'linux' && wineVersion?.type === 'proton'
                  }
                />
              </>
            )}
          </div>
        )
      case 'install':
        if (preset?.launcher) {
          return (
            <PresetInstallStep
              appName={app_name}
              presetTitle={preset.title}
              phase={presetPhase}
              downloadProgress={presetDownloadProgress}
              error={presetError}
              onContinue={handlePresetContinue}
              onRetry={() => void startPresetInstall()}
              onCheckAgain={() => void detectAndContinue()}
              onSelectManually={() => goToStep('finish')}
              onCancel={handleCancelPreset}
              showInstallerNotice={Boolean(
                preset?.installerOpensApp?.includes(
                  platform as SideloadPresetPlatform
                )
              )}
              canRetryInteractive={Boolean(
                preset?.launcher?.installer.silentArgs
              )}
              onRetryInteractive={handlePresetRetryInteractive}
            />
          )
        }
        return (
          <InstallationStep
            appName={app_name}
            title={title}
            runningSetup={runningSetup}
            handleRunExe={handleRunExe}
            onSkip={handleNextStepClick}
          />
        )
      case 'finish':
        return (
          <>
            {presetText?.note && (
              <Alert variant="info" className="sideloadPresetNote">
                {presetText.note}
              </Alert>
            )}
            {preset?.kind === 'launcher' && (
              <Alert variant="info" className="sideloadPresetNote">
                {t(
                  'sideload.presets.next-steps',
                  'Open {{title}}, sign in, install a game there, then return to this page and use "Scan games" to add it to Heroic.',
                  { title: preset.title }
                )}
              </Alert>
            )}
            {preset?.kind === 'launcher' && platform === 'win32' && (
              <Alert variant="warning" className="sideloadPresetNote">
                {t(
                  'sideload.presets.scan-platform-note',
                  'Scanning installed games is currently available on Linux and macOS only. On Windows, add games with the custom flow for now.'
                )}
              </Alert>
            )}
            <FinishStep
              appPlatform={appPlatform}
              gameUrl={gameUrl}
              setGameUrl={setGameUrl}
              customUserAgent={customUserAgent}
              setCustomUserAgent={setCustomUserAgent}
              launchFullScreen={launchFullScreen}
              setLaunchFullScreen={setLaunchFullScreen}
              winePrefix={winePrefix}
              wineVersion={wineVersion}
              selectedExe={selectedExe}
              setSelectedExe={setSelectedExe}
              fileFilters={fileFilters}
              launcherMode={preset?.kind === 'launcher'}
              presetTitle={preset?.title}
            />
          </>
        )
    }
  }

  // When the executable was already detected, allow going back to Options.
  const showNextButton =
    flowSteps[activeStep] !== 'install' ||
    (preset?.kind === 'launcher' && presetPhase === 'done')

  const noAppEntryPoint = appPlatform === 'Browser' ? !gameUrl : !selectedExe

  const lastStep = lastStepIndex === activeStep

  const presetBusy =
    preset?.kind === 'launcher' &&
    (presetPhase === 'downloading' ||
      presetPhase === 'running' ||
      presetPhase === 'detecting')

  useEffect(() => {
    onPresetBusyChange?.(presetBusy)
  }, [presetBusy, onPresetBusyChange])

  const cancelPresetRun = () => {
    presetRunId.current++
    presetStarted.current = false
    setPresetPhase('idle')
    setPresetError('')
    setPresetDownloadProgress(0)

    if (activeStep > 0) {
      setActiveStep(activeStep - 1)
    } else if (onBackToPresets) {
      onBackToPresets()
    } else {
      backdropClick()
    }
  }

  const handleCancelPreset = () => {
    if (!presetBusy) {
      cancelPresetRun()
      return
    }

    askToLeaveInstaller(t, showDialogModal, cancelPresetRun)
  }

  const presetInstallStep =
    preset?.kind === 'launcher' && flowSteps[activeStep] === 'install'

  const canReturnToPresets = Boolean(
    preset && onBackToPresets && activeStep === 0
  )

  return (
    <>
      <ModalContent className="sideloadDialog">
        {flowSteps.length > 1 && (
          <Stepper
            className="sideloadStepper"
            activeStep={activeStep}
            steps={flowSteps.map((step) =>
              preset ? presetStepInfo[step] : stepInfo[step]
            )}
          />
        )}
        <div className="stepContentRenderer">
          {renderDialogContent(flowSteps[activeStep])}
        </div>
      </ModalContent>
      <ModalFooter className="sideload">
        <div className="sideloadFooterMetadata">
          {title}
          {platformIcon()}
        </div>
        <div className="sideloadFooterButtons">
          <Button
            variant="ghost"
            onClick={() => {
              if (presetInstallStep) {
                handleCancelPreset()
                return
              }
              if (canReturnToPresets && onBackToPresets) {
                onBackToPresets()
                return
              }
              handlePreviousStepClick()
            }}
            disabled={
              addingApp ||
              runningSetup ||
              (activeStep === 0 && !canReturnToPresets)
            }
          >
            {t('button.back', 'Back')}
          </Button>
          {showNextButton && (
            <Button
              variant="primary"
              onClick={handleNextStepClick}
              disabled={
                (lastStep && (noAppEntryPoint || !wineReady)) ||
                addingApp ||
                runningSetup ||
                presetBusy
              }
            >
              {lastStep
                ? t('button.finish', 'Finish')
                : t('button.next', 'Next')}
            </Button>
          )}
        </div>
      </ModalFooter>
      {winetricksOpen && (
        <Winetricks
          appName={app_name}
          runner="sideload"
          onClose={() => setWinetricksOpen(false)}
        />
      )}
    </>
  )
}
