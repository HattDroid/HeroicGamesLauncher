import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import useSetting from 'frontend/hooks/useSetting'
import {
  Alert,
  PathSelectionBox,
  TextInputField,
  SelectField,
  SvgButton
} from 'frontend/components/UI'
import SettingsContext from '../SettingsContext'
import { defaultWineVersion } from '../util'
import { steamCompatdataPrefix } from 'common/steamPrefix'
import { MenuItem, Tooltip, Box, Stack, Typography } from '@mui/material'
import AddBoxIcon from '@mui/icons-material/AddBox'
import RemoveCircleIcon from '@mui/icons-material/RemoveCircle'
import {
  type HDRMode,
  type NVAPIMode,
  type SteamRuntimeName
} from 'common/types'
import InfoTooltip from 'frontend/components/UI/InfoTooltip'
import {
  type SteamLinuxRuntimeChoice,
  type SteamLinuxRuntimeGame
} from 'common/types/steam'

export const WinePrefix = () => {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const { getSetting, runner, gameInfo } = useContext(SettingsContext)
  const wineVersion = getSetting('wineVersion', defaultWineVersion)

  const isWin = platform === 'win32'
  const isMacWindowsSteam =
    runner === 'steam' &&
    platform === 'darwin' &&
    gameInfo?.install?.platform === 'windows'

  const [sharedWinePrefix] = useSetting('sharedWinePrefix', '')
  const [winePrefix, setWinePrefix] = useSetting('winePrefix', sharedWinePrefix)
  const [steamPrefix, setSteamPrefix] = useSetting('steamPrefix', '')

  const prefixLabel = isMacWindowsSteam
    ? t('setting.windowsSteamPrefix', 'Windows Steam prefix')
    : t('setting.wineprefix', 'WinePrefix folder')
  const prefixDialogTitle = isMacWindowsSteam
    ? t('box.windowsSteamPrefix', 'Select Windows Steam prefix folder')
    : t('box.wineprefix')

  if (isWin || wineVersion.type === 'crossover') {
    return <></>
  }

  // Empty: Steam's compatdata folder
  if (runner === 'steam' && !isMacWindowsSteam) {
    const compatdata = steamCompatdataPrefix(
      gameInfo?.install.install_path,
      gameInfo?.app_name
    )
    return (
      <PathSelectionBox
        htmlId="selectWinePrefix"
        label={t('setting.wineprefix')}
        path={steamPrefix}
        placeholder={compatdata}
        onPathChange={setSteamPrefix}
        type="directory"
        pathDialogTitle={t('box.wineprefix')}
        pathDialogDefaultPath={steamPrefix || compatdata}
        info={t(
          'infobox.steam-wineprefix',
          'Proton keeps the prefix in a pfx folder inside this folder. Leave it empty to use the folder Steam uses for this game, inside the Steam library it is installed in.'
        )}
      />
    )
  }

  return (
    <>
      <PathSelectionBox
        htmlId="selectWinePrefix"
        label={prefixLabel}
        path={winePrefix}
        onPathChange={setWinePrefix}
        type="directory"
        pathDialogTitle={prefixDialogTitle}
        pathDialogDefaultPath={winePrefix}
        noDeleteButton
        info={
          <>
            {t(
              'infobox.wine-repfix.message',
              'Wine uses what is called a WINEPREFIX to encapsulate windows applications. This prefix contains the Wine configuration files and a reproduction of the file hierarchy of C: (the main disk on a windows OS). In this reproduction of the C: drive, your game save files and dependencies installed via winetricks are stored.'
            )}{' '}
            <span
              className="link"
              onClick={() => window.api.openWinePrefixFAQ()}
            >
              WinePrefix FAQ
            </span>
          </>
        }
      />
      {gameInfo?.cloud_save_enabled ? (
        <Alert variant="warning">
          {t(
            'setting.wineprefix-save-warning',
            'Changing the Wine prefix or the Wine/Proton version can make Heroic lose track of where this game saves its data. Check the Cloud Saves tab before launching the game.'
          )}
        </Alert>
      ) : null}
    </>
  )
}

export function CrossoverBottle() {
  const { t } = useTranslation()
  const [wineCrossoverBottle, setWineCrossoverBottle] = useSetting(
    'wineCrossoverBottle',
    'Heroic'
  )
  const [wineVersion] = useSetting('wineVersion', defaultWineVersion)

  if (wineVersion.type !== 'crossover') {
    return <></>
  }

  return (
    <TextInputField
      label={t('setting.winecrossoverbottle', 'CrossOver bottle')}
      htmlId="crossoverBottle"
      value={wineCrossoverBottle}
      onChange={(newValue) => setWineCrossoverBottle(newValue)}
    />
  )
}

export function CustomWineProton() {
  const { t } = useTranslation()
  const { isDefault } = useContext(SettingsContext)
  const { platform } = useContext(ContextProvider)
  const isWin = platform === 'win32'

  const [customWinePaths, setCustomWinePaths] = useSetting(
    'customWinePaths',
    []
  )

  const [selectedPath, setSelectedPath] = useState('')

  useEffect(() => {
    setSelectedPath(customWinePaths.length ? customWinePaths[0] : '')
  }, [customWinePaths])

  function selectCustomPath() {
    window.api
      .openDialog({
        buttonLabel: t('box.choose'),
        properties: ['openFile'],
        title: t('box.customWine', 'Select the Wine or Proton Binary')
      })
      .then((path) => {
        if (path && !customWinePaths.includes(path)) {
          setCustomWinePaths([...customWinePaths, path])
        }
      })
  }

  function removeCustomPath() {
    const newPaths = customWinePaths.filter((path) => path !== selectedPath)
    setCustomWinePaths(newPaths)
    return setSelectedPath(customWinePaths.length ? customWinePaths[0] : '')
  }

  if (!isDefault || isWin) {
    return <></>
  }

  return (
    <SelectField
      label={t('setting.customWineProton', 'Custom Wine/Proton paths')}
      htmlId="selectWinePath"
      disabled={!customWinePaths.length}
      extraClass="rightButtons"
      value={selectedPath}
      onChange={(e) => setSelectedPath(e.target.value)}
      afterSelect={
        <div className="iconsWrapper rightButtons addRemoveSvgButtons">
          <SvgButton onClick={() => removeCustomPath()}>
            <Tooltip
              title={t('tooltip.removepath', 'Remove path')}
              placement="bottom"
              arrow
            >
              <RemoveCircleIcon
                data-testid="removeWinePath"
                style={{
                  color: selectedPath
                    ? 'var(--danger)'
                    : 'var(--status-warning)',
                  cursor: selectedPath ? 'pointer' : ''
                }}
                fontSize="large"
              />
            </Tooltip>
          </SvgButton>{' '}
          <SvgButton
            onClick={() => selectCustomPath()}
            className={`is-primary`}
          >
            <Tooltip
              title={t('tooltip.addpath', 'Add new path')}
              placement="bottom"
              arrow
            >
              <AddBoxIcon
                data-testid="addWinePath"
                style={{ color: 'var(--success)', cursor: 'pointer' }}
                fontSize="large"
              />
            </Tooltip>
          </SvgButton>
        </div>
      }
    >
      {customWinePaths.map((path: string) => (
        <MenuItem key={path} value={path}>
          {path}
        </MenuItem>
      ))}
    </SelectField>
  )
}

export const HdrMode = () => {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const { isLinuxNative } = useContext(SettingsContext)
  const [hdrMode, setHdrMode] = useSetting('hdrMode', 'auto')

  if (platform !== 'linux' || isLinuxNative) {
    return <></>
  }

  return (
    <SelectField
      htmlId="hdrMode"
      label={t('setting.hdrMode.label', 'HDR')}
      value={hdrMode}
      onChange={(event) => setHdrMode(event.target.value as HDRMode)}
      info={t(
        'help.hdrMode',
        'Auto lets the game and compositor negotiate HDR. Force is useful on compositors that do not report HDR headroom (for example KDE Plasma or Hyprland). Off disables HDR for games with washed-out or broken output.'
      )}
    >
      <MenuItem value="auto">
        {t('setting.hdrMode.auto', 'Auto (recommended)')}
      </MenuItem>
      <MenuItem value="force">{t('setting.hdrMode.force', 'Force')}</MenuItem>
      <MenuItem value="off">{t('setting.hdrMode.off', 'Off')}</MenuItem>
    </SelectField>
  )
}

export const ProtonNvapi = () => {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const [wineVersion] = useSetting('wineVersion', defaultWineVersion)
  const [nvapiMode, setNvapiMode] = useSetting('nvapiMode', 'auto')

  if (platform !== 'linux' || wineVersion.type !== 'proton') {
    return <></>
  }

  return (
    <SelectField
      htmlId="nvapiMode"
      label={t('setting.nvapiMode.label', 'NVAPI / DLSS')}
      value={nvapiMode}
      onChange={(event) => setNvapiMode(event.target.value as NVAPIMode)}
      info={t(
        'help.nvapiMode',
        'Proton enables NVAPI by default. Turn it off if a game crashes or freezes on a non-NVIDIA GPU, or force it for games that do not enable DLSS automatically.'
      )}
    >
      <MenuItem value="auto">
        {t('setting.nvapiMode.auto', 'Auto (recommended)')}
      </MenuItem>
      <MenuItem value="off">{t('setting.nvapiMode.off', 'Off')}</MenuItem>
      <MenuItem value="force">{t('setting.nvapiMode.force', 'Force')}</MenuItem>
    </SelectField>
  )
}

// Names as they appear in the Steam client
const RUNTIME_NAMES = {
  'umu-scout': 'Steam Linux Runtime 1.0 (scout-on-soldier)',
  'umu-soldier': 'Steam Linux Runtime 2.0 (soldier)',
  'umu-sniper': 'Steam Linux Runtime 3.0 (sniper)',
  'umu-steamrt4': 'Steam Linux Runtime 4.0'
} as const satisfies Record<SteamRuntimeName, string>

export function SteamRuntime() {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const { isDefault, isLinuxNative, runner } = useContext(SettingsContext)
  const [gameSteamRuntime, setGameSteamRuntime] = useSetting(
    'steamRuntime',
    false
  )
  const [defaultSteamRuntime, setDefaultSteamRuntime] = useSetting(
    'defaultSteamRuntime',
    false
  )

  const steamRuntime = isDefault ? defaultSteamRuntime : gameSteamRuntime
  const setSteamRuntime = isDefault
    ? setDefaultSteamRuntime
    : setGameSteamRuntime

  // Steam launches ignore this setting
  if (
    platform !== 'linux' ||
    (!isDefault && (!isLinuxNative || runner === 'steam'))
  )
    return <></>

  return (
    <>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        gap={2}
      >
        <Typography>
          {isDefault
            ? t(
                'setting.steamRuntime.defaultLabel',
                'Default Steam runtime (native Linux games)'
              )
            : t(
                'setting.steamRuntime.label',
                'Steam runtime (native Linux games)'
              )}
        </Typography>
        <Box
          display="flex"
          flexDirection="row"
          alignItems="center"
          gap={2}
          width="60%"
          sx={{
            [`& .selectFieldWrapper`]: {
              paddingTop: 0,
              paddingBottom: 0
            }
          }}
        >
          <SelectField
            htmlId="steamruntime"
            onChange={({ target }) =>
              setSteamRuntime(
                target.value !== 'none' && (target.value as SteamRuntimeName)
              )
            }
            value={steamRuntime || 'none'}
          >
            <MenuItem value={'none'}>
              {t('setting.steamRuntime.noRuntimeOption', 'None (run on host)')}
            </MenuItem>
            {Object.entries(RUNTIME_NAMES).map(([id, name]) => (
              <MenuItem key={id} value={id}>
                {name}
              </MenuItem>
            ))}
          </SelectField>
          <InfoTooltip
            content={t(
              'help.steamruntime',
              'Run native Linux games inside a Steam Linux Runtime container. The global default applies to games without an explicit per-game choice; Proton games are launched through umu automatically.'
            )}
            label={t(
              'setting.steamRuntime.label',
              'Steam runtime (native Linux games)'
            )}
          />
        </Box>
      </Stack>
    </>
  )
}

// Names as they appear in the Steam client
const AURELIA_RUNTIMES: Record<string, string> = {
  scout: 'Steam Linux Runtime 1.0 (scout)',
  soldier: 'Steam Linux Runtime 2.0 (soldier)',
  sniper: 'Steam Linux Runtime 3.0 (sniper)',
  steamrt4: 'Steam Linux Runtime 4.0'
}

const CHOICES: SteamLinuxRuntimeChoice[] = [
  'auto',
  'none',
  'scout',
  'soldier',
  'sniper',
  'steamrt4'
]

/** Steam games: Aurelia's runtime container. */
export function AureliaLinuxRuntime() {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const { isDefault, isLinuxNative, runner, appName } =
    useContext(SettingsContext)
  const [choice, setChoice] = useSetting('aureliaLinuxRuntime', 'auto')
  // Aurelia's stored state, read once
  const [stored, setStored] = useState<SteamLinuxRuntimeGame>()

  // Only native builds use these
  const shown =
    platform === 'linux' && !isDefault && runner === 'steam' && isLinuxNative

  useEffect(() => {
    if (!shown) return
    void window.api.getSteamLinuxRuntime(appName).then(setStored)
  }, [shown, appName])

  if (!shown || stored?.supported === false) {
    return <></>
  }

  const change = async (value: SteamLinuxRuntimeChoice) => {
    setChoice(value)
    try {
      setStored(await window.api.setSteamLinuxRuntime(appName, value))
    } catch (error) {
      window.api.logError(
        `Could not set the Steam Linux Runtime: ${String(error)}`
      )
    }
  }

  // Auto's pick, if Aurelia stores auto
  const autoPick = stored?.choice === 'auto' ? stored.effective : undefined
  const autoName =
    autoPick === 'none'
      ? t('setting.aureliaLinuxRuntime.host', 'no container')
      : autoPick && (AURELIA_RUNTIMES[autoPick] ?? autoPick)
  const autoLabel =
    choice === 'auto' && autoName
      ? t('setting.aureliaLinuxRuntime.autoNative', 'Auto ({{name}})', {
          name: autoName
        })
      : t('setting.aureliaLinuxRuntime.auto', 'Auto')

  return (
    <SelectField
      htmlId="aureliaLinuxRuntime"
      label={t('setting.aureliaLinuxRuntime.label', 'Steam Linux Runtime')}
      info={t(
        'help.aureliaLinuxRuntime',
        'Aurelia runs Steam games in the container Steam would use. Pick another runtime, or none to run the game on the host. Applies on the next launch.'
      )}
      onChange={(event) =>
        void change(event.target.value as SteamLinuxRuntimeChoice)
      }
      value={CHOICES.includes(choice) ? choice : 'auto'}
    >
      {CHOICES.map((id) => (
        <MenuItem key={id} value={id}>
          {id === 'auto'
            ? autoLabel
            : id === 'none'
              ? t('setting.aureliaLinuxRuntime.none', 'None (run on host)')
              : AURELIA_RUNTIMES[id]}
        </MenuItem>
      ))}
    </SelectField>
  )
}

export const UmuGameId = () => {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const [wineVersion] = useSetting('wineVersion', defaultWineVersion)
  const [umuGameId, setUmuGameId] = useSetting('umuGameId', '')

  if (platform !== 'linux' || wineVersion.type !== 'proton') {
    return <></>
  }

  return (
      <TextInputField
        htmlId="umuGameId"
        label={t('setting.umuGameId', 'UMU GAMEID override')}
        placeholder={t(
          'placeholder.umuGameId',
          'Leave blank to use the value from the UMU database'
        )}
        value={umuGameId}
        onChange={(newValue) => setUmuGameId(newValue)}
        info={t(
          'help.umuGameId',
          'UMU uses GAMEID to apply Proton fixes and store metadata. Set this only when the game is missing from the UMU database or the wrong fixes are applied.'
        )}
      />
  )
}
