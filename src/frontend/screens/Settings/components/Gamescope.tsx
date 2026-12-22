import { ChangeEvent, useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Chip,
  SelectField,
  SettingsCard,
  TextInputField,
  ToggleSwitch,
  UpdateComponent
} from 'frontend/components/UI'
import useSetting from 'frontend/hooks/useSetting'
import type { GameScopeSettings } from 'common/types'
import ContextProvider from 'frontend/state/ContextProvider'
import { MenuItem } from '@mui/material'
import {
  Gauge,
  MonitorCog,
  SlidersHorizontal,
  TerminalSquare
} from 'lucide-react'

const GAMESCOPE_DOCS_URL = 'https://github.com/ValveSoftware/gamescope#options'

type Resolution = [label: string, width: number, height: number]

const GAME_RESOLUTIONS: Resolution[] = [
  ['480p', 854, 480],
  ['720p', 1280, 720],
  ['1080p', 1920, 1080],
  ['1440p', 2560, 1440],
  ['4K', 3840, 2160]
]

const UPSCALE_RESOLUTIONS: Resolution[] = [
  ...GAME_RESOLUTIONS.slice(2),
  ['8K', 7680, 4320]
]

const Gamescope = () => {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const isLinux = platform === 'linux'
  const [gamescope, setGamescope] = useSetting('gamescope', {
    enableUpscaling: false,
    enableLimiter: false,
    enableForceGrabCursor: false,
    enableHDR: false,
    enableAdaptiveSync: false,
    windowType: 'fullscreen',
    gameWidth: '',
    gameHeight: '',
    upscaleHeight: '',
    upscaleWidth: '',
    upscaleMethod: 'fsr',
    fpsLimiter: '',
    fpsLimiterNoFocus: '',
    additionalOptions: ''
  })
  const [fetching, setFetching] = useState(true)
  const [isInstalled, setIsInstalled] = useState(false)
  const [monitor, setMonitor] = useState<{ width: number; height: number }>()
  const [additionalOptions, setAdditionalOptions] = useState(
    gamescope.additionalOptions ?? ''
  )

  const update = (changes: Partial<GameScopeSettings>) =>
    setGamescope({ ...gamescope, ...changes })

  useEffect(() => {
    if (!isLinux) return
    void window.api
      .hasExecutable('gamescope')
      .catch(() => false)
      .then((installed) => {
        setIsInstalled(installed)
        setFetching(false)
      })
  }, [])

  // Keeps the current values when the detection fails
  const detectResolution = async (changes: Partial<GameScopeSettings> = {}) => {
    const display = await window.api.getPrimaryDisplay().catch(() => undefined)
    if (!display?.width || !display.height) return
    setMonitor(display)
    update({
      ...changes,
      upscaleWidth: String(display.width),
      upscaleHeight: String(display.height)
    })
  }

  const toggleUpscaling = () => {
    const enableUpscaling = !gamescope.enableUpscaling
    update({ enableUpscaling })
    if (
      enableUpscaling &&
      !gamescope.upscaleWidth &&
      !gamescope.upscaleHeight
    ) {
      void detectResolution({ enableUpscaling })
    }
  }

  // The props shared by all switches, and by all fields for whole numbers
  const flag = (
    key:
      | 'enableUpscaling'
      | 'enableLimiter'
      | 'enableForceGrabCursor'
      | 'enableHDR'
      | 'enableAdaptiveSync'
  ) => ({
    value: gamescope[key] || false,
    handleChange: () =>
      setGamescope({ ...gamescope, [key]: !gamescope[key] })
  })
  const number = (
    key:
      | 'gameWidth'
      | 'gameHeight'
      | 'upscaleWidth'
      | 'upscaleHeight'
      | 'fpsLimiter'
      | 'fpsLimiterNoFocus',
    maxLength = 4
  ) => ({
    htmlId: key,
    placeholder: '',
    maxLength,
    value: gamescope[key],
    onChange: (value: string) => {
      if (/^\d*$/.test(value)) setGamescope({ ...gamescope, [key]: value })
    }
  })

  const resolutionChips = (
    resolutions: Resolution[],
    widthKey: 'gameWidth' | 'upscaleWidth',
    heightKey: 'gameHeight' | 'upscaleHeight'
  ) =>
    resolutions.map(([label, width, height]) => (
      <Chip
        key={label}
        active={
          gamescope[widthKey] === String(width) &&
          gamescope[heightKey] === String(height)
        }
        onClick={() =>
          setGamescope({
            ...gamescope,
            [widthKey]: String(width),
            [heightKey]: String(height)
          })
        }
      >
        {label}
      </Chip>
    ))

  if (!isLinux) {
    return <></>
  }

  if (fetching) {
    return (
      <UpdateComponent
        message={t(
          'settings.gamescope.searchMsg',
          'Searching for gamescope executable.'
        )}
      />
    )
  }

  if (!isInstalled) {
    return (
      <Alert variant="error">
        {window.isFlatpak
          ? t(
              'setting.gamescope.warningFlatpak',
              "We could not find a compatible version of gamescope. Install gamescope's flatpak package with runtime {{runtimeVersion}} and restart Heroic.",
              { runtimeVersion: window.flatpakRuntimeVersion }
            )
          : t(
              'setting.gamescope.missingMsg',
              'We could not find gamescope on the PATH. Install it or add it to the PATH.'
            )}
      </Alert>
    )
  }

  const upscaleMethods = [
    { name: 'AMD FidelityFX™ Super Resolution 1.0 (FSR)', value: 'fsr' },
    {
      name: t('options.gamescope.nis', 'NVIDIA image scale (NIS)'),
      value: 'nis'
    },
    {
      name: t('options.gamescope.interger', 'Interger Upscale'),
      value: 'integer'
    },
    { name: t('options.gamescope.stretch', 'Stretch image'), value: 'stretch' }
  ]

  const windowTypes = [
    {
      name: t('options.gamescope.fullscreen', 'Fullscreen'),
      value: 'fullscreen'
    },
    {
      name: t('options.gamescope.borderless', 'Borderless'),
      value: 'borderless'
    },
    {
      name: t('options.gamescope.windowed', 'Windowed'),
      value: 'windowed'
    }
  ]

  return (
    <div className="gamescopeSettings">
      <SettingsCard
        glyph={MonitorCog}
        title={t('settings.section.gamescopeUpscaling', 'Upscaling')}
      >
        <ToggleSwitch
          htmlId="gamescopeUpscaleToggle"
          {...flag('enableUpscaling')}
          handleChange={toggleUpscaling}
          title={t('setting.gamescope.enableUpscaling', 'Enables upscaling')}
          description={t(
            'setting.gamescope.enableUpscaling-description',
            'Scale the game below native resolution and upscale it'
          )}
        />
        {gamescope.enableUpscaling && (
          <>
            <SelectField
              label={t('options.gamescope.upscaleMethod', 'Upscale method')}
              htmlId="upscaleMethod"
              info={t(
                'help.gamescope.upscaleMethod',
                'The upscaling method gamescope should use.'
              )}
              onChange={(event) => update({ upscaleMethod: event.target.value })}
              value={gamescope.upscaleMethod}
            >
              {upscaleMethods.map((el) => (
                <MenuItem value={el.value} key={el.value}>
                  {el.name}
                </MenuItem>
              ))}
            </SelectField>
            <div className="rowWithAction">
              <div className="row">
                <TextInputField
{...number('gameWidth')}
                  label={t('options.gamescope.gameWidth', 'Game width')}
                  info={t(
                    'help.gamescope.gameWidth',
                    'The width resolution used by the game. A 16:9 aspect ratio is assumed by gamescope.'
                  )}
                />
                <TextInputField
{...number('gameHeight')}
                  label={t('options.gamescope.gameHeight', 'Game height')}
                  info={t(
                    'help.gamescope.gameHeight',
                    'The height resolution used by the game. A 16:9 aspect ratio is assumed by gamescope.'
                  )}
                />
              </div>
              <div className="presetChips">
                {resolutionChips(GAME_RESOLUTIONS, 'gameWidth', 'gameHeight')}
              </div>
            </div>
            <div className="rowWithAction">
              <div className="row">
                <TextInputField
{...number('upscaleWidth')}
                  label={t('options.gamescope.upscaleWidth', 'Upscale width')}
                  info={t(
                    'help.gamescope.upscaleWidth',
                    'The width resolution used by gamescope. A 16:9 aspect ratio is assumed.'
                  )}
                />
                <TextInputField
{...number('upscaleHeight')}
                  label={t('options.gamescope.upscaleHeight', 'Upscale height')}
                  info={t(
                    'help.gamescope.upscaleHeight',
                    'The height resolution used by gamescope. A 16:9 aspect ratio is assumed.'
                  )}
                />
              </div>
              <div className="presetChips">
                <Chip
                  active={
                    !!monitor &&
                    gamescope.upscaleWidth ===
                      String(monitor.width) &&
                    gamescope.upscaleHeight === String(monitor.height)
                  }
                  title={
                    monitor
                      ? `${monitor.width}x${monitor.height}`
                      : undefined
                  }
                  onClick={() => void detectResolution()}
                >
                  {t('options.gamescope.monitorResolution', 'Monitor')}
                </Chip>
                {resolutionChips(
                  UPSCALE_RESOLUTIONS,
                  'upscaleWidth',
                  'upscaleHeight'
                )}
              </div>
            </div>
            <SelectField
              label={t('options.gamescope.windowType', 'Window type')}
              htmlId="windowType"
              info={t(
                'help.gamescope.windowType',
                'How gamescope displays the game window.'
              )}
              onChange={(event) => update({ windowType: event.target.value })}
              value={gamescope.windowType}
            >
              {windowTypes.map((el) => (
                <MenuItem value={el.value} key={el.value}>
                  {el.name}
                </MenuItem>
              ))}
            </SelectField>
          </>
        )}
      </SettingsCard>

      <SettingsCard
        glyph={Gauge}
        title={t('settings.section.gamescopeLimiter', 'Frame limiter')}
      >
        <ToggleSwitch
          htmlId="gamescopeLimiterToggle"
          {...flag('enableLimiter')}
          title={t('setting.gamescope.enableLimiter', 'Enable FPS limiter')}
          description={t(
            'setting.gamescope.enableLimiter-description',
            'Cap the frame rate through gamescope'
          )}
        />
        {gamescope.enableLimiter && (
          <div className="row">
            <TextInputField
{...number('fpsLimiter', 3)}
              label={t('options.gamescope.fpsLimiter', 'FPS limiter')}
              info={t(
                'help.gamescope.fpsLimiter',
                'The frame rate limit gamescope should limit per second.'
              )}
            />
            <TextInputField
{...number('fpsLimiterNoFocus', 3)}
              label={t(
                'options.gamescope.fpsLimiterNoFocus',
                'FPS limiter (no focus)'
              )}
              info={t(
                'help.gamescope.fpsLimiterNoFocus',
                'The frame rate limit gamescope should limit per second if the game is not focused.'
              )}
            />
          </div>
        )}
      </SettingsCard>

      <SettingsCard
        glyph={SlidersHorizontal}
        title={t('settings.section.gamescopeDisplay', 'Display')}
      >
        <ToggleSwitch
          htmlId="gamescopeForceGrabCursorToggle"
          {...flag('enableForceGrabCursor')}
          title={t(
            'setting.gamescope.enableForceGrabCursor',
            'Enable force grab cursor'
          )}
          info={t(
            'help.gamescope.forceGrabCursor',
            'Always use relative mouse mode instead of flipping dependent on cursor visibility. (useful for when applications keep losing focus)'
          )}
        />
        <ToggleSwitch
          htmlId="gamescopeHDRToggle"
          {...flag('enableHDR')}
          title={t('setting.gamescope.enableHDR', 'Enable HDR')}
          info={t(
            'help.gamescope.hdr',
            'Ask gamescope to enable HDR output. The display, compositor and game must support HDR.'
          )}
        />
        <ToggleSwitch
          htmlId="gamescopeAdaptiveSyncToggle"
          {...flag('enableAdaptiveSync')}
          title={t(
            'setting.gamescope.enableAdaptiveSync',
            'Enable adaptive sync (VRR)'
          )}
          info={t(
            'help.gamescope.adaptiveSync',
            'Enable variable refresh rate for the game window when supported by the display.'
          )}
        />
      </SettingsCard>

      <SettingsCard
        glyph={TerminalSquare}
        title={t(
          'settings.section.gamescopeAdditionalOptions',
          'Additional options'
        )}
      >
        <TextInputField
          label={t('options.gamescope.additionalOptions', 'Additional options')}
          htmlId="additionalOptions"
          placeholder=""
          value={additionalOptions}
          info={t(
            'help.gamescope.additionalOptions',
            'Additional commandline flags to pass into gamescope.'
          )}
          onChange={setAdditionalOptions}
          onBlur={(event: ChangeEvent<HTMLInputElement>) =>
            update({ additionalOptions: event.currentTarget.value })
          }
        />
        <Alert variant="warning">
          {t(
            'setting.gamescope.additionalOptionsWarning',
            'Options are passed to gamescope as-is. Invalid or unsupported flags can prevent the game from launching.'
          )}{' '}
          <a
            className="underlined"
            href=""
            onClick={(event) => {
              event.preventDefault()
              void window.api.openExternalUrl(GAMESCOPE_DOCS_URL)
            }}
          >
            {t(
              'setting.gamescope.additionalOptionsDocs',
              'Check the gamescope documentation'
            )}
          </a>
        </Alert>
      </SettingsCard>
    </div>
  )
}

export default Gamescope
