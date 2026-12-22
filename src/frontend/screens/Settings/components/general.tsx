import { useTranslation } from 'react-i18next'
import useSetting from 'frontend/hooks/useSetting'
import {
  PathSelectionBox,
  SelectField,
  ToggleSwitch,
  Alert,
  Button,
  Icon,
  InfoTooltip,
  SettingRow,
  TextInputField
} from 'frontend/components/UI'
import { hasHelp } from 'frontend/hooks/hasHelp'
import { useContext, useEffect, useState, ChangeEvent } from 'react'
import ContextProvider from 'frontend/state/ContextProvider'
import {
  LibraryTopSectionOptions,
  ExperimentalFeatures as IExperimentalFeatures
} from 'common/types'
import { MenuItem, SelectChangeEvent } from '@mui/material'
import SettingsContext from '../SettingsContext'
import './DownloadUnits.css'
import { useDisplayUnits } from 'frontend/state/DisplayUnits'
import { type DisplayUnits, MEBIBYTES, MEGABYTES } from 'common/format'
import { Brush, Trash2 } from 'lucide-react'

export const DefaultInstallPath = () => {
  const { t } = useTranslation()

  hasHelp(
    'defaultInstallPath',
    t('setting.default-install-path'),
    <p>
      {t(
        'help.content.defaultInstallPath',
        'This is the default path preselected when installing games.'
      )}
    </p>
  )
  const [defaultInstallPath, setDefaultInstallPath] = useSetting(
    'defaultInstallPath',
    ''
  )

  return (
    <PathSelectionBox
      type="directory"
      onPathChange={setDefaultInstallPath}
      path={defaultInstallPath}
      pathDialogTitle={t('box.default-install-path')}
      pathDialogDefaultPath={defaultInstallPath}
      label={t('setting.default-install-path')}
      htmlId="default_install_path"
      noDeleteButton
    />
  )
}

export const WinePrefixesBasePath = () => {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const { isDefault } = useContext(SettingsContext)
  const isWindows = platform === 'win32'

  const [defaultWinePrefixDir, setDefaultWinePrefixDir] = useSetting(
    'defaultWinePrefixDir',
    ''
  )

  if (!isDefault || isWindows) {
    return <></>
  }

  return (
    <PathSelectionBox
      htmlId="selectDefaultWinePrefix"
      label={t('setting.defaultWinePrefix', 'Set folder for new Wine prefixes')}
      path={defaultWinePrefixDir}
      onPathChange={setDefaultWinePrefixDir}
      type="directory"
      pathDialogTitle={t(
        'toolbox.settings.wineprefix',
        'Select a folder for new Wine prefixes'
      )}
      noDeleteButton
      pathDialogDefaultPath={defaultWinePrefixDir}
    />
  )
}

export const LibraryTopSection = () => {
  const { t } = useTranslation()
  const { handleLibraryTopSection } = useContext(ContextProvider)
  const [libraryTopSection, setLibraryTopSection] = useSetting(
    'libraryTopSection',
    'disabled'
  )

  const onSectionChange = (event: SelectChangeEvent) => {
    const newValue = event.target.value as LibraryTopSectionOptions
    handleLibraryTopSection(newValue)
    setLibraryTopSection(newValue)
  }

  return (
    <SelectField
      label={t('setting.library_top_section', 'Library top section')}
      htmlId="library_top_section_selector"
      onChange={onSectionChange}
      value={libraryTopSection}
    >
      <MenuItem value="recently_played">
        {t(
          'setting.library_top_option.recently_played',
          'Recently played games'
        )}
      </MenuItem>
      <MenuItem value="recently_played_installed">
        {t(
          'setting.library_top_option.recently_played_installed',
          'Recently played games (only installed)'
        )}
      </MenuItem>
      <MenuItem value="favourites">
        {t('setting.library_top_option.favourites', 'Favourite games')}
      </MenuItem>
      <MenuItem value="disabled">
        {t('setting.library_top_option.disabled', 'Disabled')}
      </MenuItem>
    </SelectField>
  )
}

export const MaxRecentGames = () => {
  const { t } = useTranslation()
  const { isDefault } = useContext(SettingsContext)

  const [maxRecentGames, setMaxRecentGames] = useSetting('maxRecentGames', 5)

  if (!isDefault) {
    return <></>
  }

  return (
    <SelectField
      label={t('setting.maxRecentGames', 'Recent Games to Show')}
      htmlId="setMaxRecentGames"
      extraClass="smaller"
      onChange={(event) => setMaxRecentGames(Number(event.target.value))}
      value={maxRecentGames.toString()}
    >
      {Array.from(Array(10).keys()).map((n) => (
        <MenuItem key={n + 1} value={n + 1}>
          {n + 1}
        </MenuItem>
      ))}
    </SelectField>
  )
}

export const MaxWorkers = () => {
  const { t } = useTranslation()
  const [maxWorkers, setMaxWorkers] = useSetting('maxWorkers', 0)
  const [maxCpus, setMaxCpus] = useState(maxWorkers)

  useEffect(() => {
    const getMoreInfo = async () => {
      const cores = await window.api.getMaxCpus()
      setMaxCpus(cores)
    }
    getMoreInfo()
  }, [maxWorkers])

  return (
    <SelectField
      htmlId="max_workers"
      label={t('setting.maxworkers')}
      description={t(
        'setting.maxworkers-description',
        'More workers download faster but use more CPU and bandwidth. Max uses every core.'
      )}
      onChange={(event) => setMaxWorkers(Number(event.target.value))}
      value={maxWorkers.toString()}
      extraClass="smaller"
    >
      {Array.from(Array(maxCpus).keys()).map((n) => (
        <MenuItem key={n + 1} value={n + 1}>
          {n + 1}
        </MenuItem>
      ))}
      <MenuItem key={0} value={0}>
        Max
      </MenuItem>
    </SelectField>
  )
}

export const DownloadUnits = () => {
  const { t } = useTranslation()
  const [units, setUnitsSetting] = useSetting('downloadUnits', 'mib')
  const setUnits = useDisplayUnits((state) => state.setUnits)

  useEffect(() => {
    setUnits(units)
  }, [units, setUnits])

  return (
    <SelectField
      htmlId="units_selector"
      label={t('setting.units', 'Size and speed units')}
      description={t(
        'setting.units-description',
        'How sizes and speeds are shown.'
      )}
      info={t(
        'setting.units-info',
        '1 {{mib}} = 1,048,576 bytes; 1 {{mb}} = 1,000,000 bytes, so the same size or speed shows about 5% higher in {{mb}}.',
        {
          mib: MEBIBYTES,
          mb: MEGABYTES
        }
      )}
      value={units}
      extraClass="downloadUnitsSelect"
      onChange={(event) => setUnitsSetting(event.target.value as DisplayUnits)}
    >
      <MenuItem value="mib">
        {t('setting.units-option-mib', '{{unit}} (binary)', {
          unit: MEBIBYTES
        })}
      </MenuItem>
      <MenuItem value="mb">
        {t('setting.units-option-mb', '{{unit}} (decimal)', {
          unit: MEGABYTES
        })}
      </MenuItem>
    </SelectField>
  )
}

/**
 * Aurelia setting: download a Steam game's other version when it is picked,
 * or only on the next launch.
 */
export const SteamPlatformSwitchInstall = () => {
  const { t } = useTranslation()
  const [mode, setMode] = useState<'play' | 'switch'>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void window.api.getSteamPlatformSwitchInstall().then(setMode)
  }, [])

  // Not on Linux, or unreadable
  if (!mode) {
    return <></>
  }

  const toggle = async () => {
    // One call at a time
    if (busy) return
    const next = mode === 'switch' ? 'play' : 'switch'
    setBusy(true)
    setMode(next)
    try {
      setMode(await window.api.setSteamPlatformSwitchInstall(next))
    } catch {
      setMode(mode)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ToggleSwitch
      description={t(
        'setting.steamPlatformSwitchInstall-description',
        'Start the download when you close the game settings after picking the Linux or Windows version of a Steam game, instead of on its next launch'
      )}
      htmlId="steamPlatformSwitchInstall"
      value={mode === 'switch'}
      disabled={busy}
      handleChange={() => void toggle()}
      title={t(
        'setting.steamPlatformSwitchInstall',
        'Download Steam game versions when switching'
      )}
    />
  )
}

export const CustomCSS = () => {
  const { t } = useTranslation()
  const [customCSS, setCustomCSS] = useSetting('customCSS', '')

  const handleCustomCSS = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setCustomCSS(event.currentTarget.value)
    window.setCustomCSS(event.currentTarget.value)
  }

  return (
    <div className="customCSSField">
      <label className="customCSSLabel" htmlFor="customCSSArea">
        {t('settings.custom_css.title', 'Custom CSS style')}
      </label>
      <textarea
        id="customCSSArea"
        defaultValue={customCSS}
        className="customCSSArea"
        onChange={handleCustomCSS}
        rows={5}
      />
      <Alert variant="warning">
        {t(
          'setting.custom_css.warning',
          "Warning: this applies to the whole frontend. That means the wrong style can render Heroic unusable. If needed, the setting can be changes manually in `~/.config/heroic/config.json`. Do NOT copy styles from sources you don't trust."
        )}
      </Alert>
    </div>
  )
}

export const ExperimentalFeatures = () => {
  const FEATURES: (keyof IExperimentalFeatures)[] = [
    'enableHelp',
    'cometSupport'
  ]

  if (window.platform === 'darwin' || window.isFlatpak) {
    FEATURES.push('steamExperimentalSupport')
  }

  const { t } = useTranslation()
  const [experimentalFeatures, setExperimentalFeatures] = useSetting(
    'experimentalFeatures',
    {
      enableHelp: false,
      cometSupport: true
    }
  )
  const { handleExperimentalFeatures } = useContext(ContextProvider)

  const toggleFeature = (feature: keyof IExperimentalFeatures) => {
    const newFeatures = {
      ...experimentalFeatures,
      [feature]: !experimentalFeatures[feature]
    }
    setExperimentalFeatures(newFeatures) // update settings
    handleExperimentalFeatures(newFeatures) // update global state
  }

  /*
    Translations:
    t('setting.experimental_features.enableNewDesign', 'New design')
    t('setting.experimental_features.enableHelp', 'Help component')
    t('setting.experimental_features.cometSupport', 'Comet support')
    t('setting.experimental_features.steamExperimentalSupport', 'Steam integration (experimental)')
  */

  const descriptions: Partial<Record<keyof IExperimentalFeatures, string>> = {
    enableHelp: t(
      'setting.experimental_features_description.enableHelp',
      'Show an in-app help panel explaining the setting you are hovering'
    ),
    cometSupport: t(
      'setting.experimental_features_description.cometSupport',
      'Enable GOG Galaxy features such as achievements and multiplayer'
    ),
    steamExperimentalSupport: t(
      'setting.experimental_features_description.steamExperimentalSupport',
      'Enable Steam integration on macOS and Flatpak. It is still unstable and may not work correctly.'
    )
  }

  return (
    <>
      {FEATURES.map((feature) => {
        return (
          <div key={feature}>
            <ToggleSwitch
              htmlId={feature}
              value={experimentalFeatures[feature]}
              handleChange={() => toggleFeature(feature)}
              title={t(`setting.experimental_features.${feature}`, feature)}
              description={descriptions[feature]}
            />
          </div>
        )
      })}
    </>
  )
}

export const ClearCache = () => {
  const { refreshLibrary } = useContext(ContextProvider)
  const { t } = useTranslation()

  async function clearHeroicCache() {
    const storage: Storage = window.localStorage
    storage.removeItem('updates')
    window.api.clearCache(true)
    return refreshLibrary({ runInBackground: true })
  }

  async function clearImagesCacheOnly() {
    await window.api.clearImagesCache()
    refreshLibrary({ runInBackground: true })
  }

  const details = (
    <>
      {t(
        'settings.advanced.clearCache.help1',
        'This action will clear the following caches:'
      )}
      <ul>
        <li>
          {t(
            'settings.advanced.clearCache.help2',
            'Third-party game info (scores, steam compatibility, howlongtobeat, pcgamingwiki, applegamingwiki)'
          )}
        </li>
        <li>
          {t(
            'settings.advanced.clearCache.help3',
            'Legendary library info (list of games, install dialog info, game info)'
          )}
        </li>
        <li>
          {t(
            'settings.advanced.clearCache.help4',
            'GOG library info (list of games, install dialog info, api info -i.e: requirements-)'
          )}
        </li>
        <li>
          {t(
            'settings.advanced.clearCache.help5',
            'Amazon library info (list of games, install dialog info)'
          )}
        </li>
      </ul>
      {t('settings.advanced.clearCache.help6', 'This will NOT delete:')}
      <ul>
        <li>{t('settings.advanced.clearCache.help7', 'Store login')}</li>
        <li>{t('settings.advanced.clearCache.help8', 'Installed games')}</li>
        <li>{t('settings.advanced.clearCache.help9', 'Games settings')}</li>
        <li>
          {t('settings.advanced.clearCache.help10', 'Heroic configuration')}
        </li>
      </ul>
    </>
  )

  return (
    <>
      <SettingRow
        label={t('settings.advanced.title.clearCache', 'Clear cache')}
        labelAfter={
          <InfoTooltip
            content={details}
            label={t('settings.advanced.title.clearCache', 'Clear cache')}
          />
        }
        description={t(
          'settings.advanced.clearCache.description',
          'Drops the cached game and store data so Heroic fetches it again. Your games, logins and settings are kept.'
        )}
      >
        <Button
          variant="dangerSubtle"
          icon={<Icon glyph={Brush} size="md" />}
          onClick={async () => clearHeroicCache()}
        >
          {t('settings.clear-cache', 'Clear Heroic cache')}
        </Button>
      </SettingRow>
      <SettingRow
        label={t(
          'settings.advanced.title.clearImagesCache',
          'Clear images cache'
        )}
        description={t(
          'settings.advanced.clearImagesCache.description',
          'Drops only the downloaded cover artwork so it is re-downloaded, with rate limiting.'
        )}
      >
        <Button
          variant="dangerSubtle"
          icon={<Icon glyph={Brush} size="md" />}
          onClick={async () => clearImagesCacheOnly()}
        >
          {t('settings.clear-images-cache', 'Clear images cache')}
        </Button>
      </SettingRow>
    </>
  )
}

export const ResetHeroic = () => {
  const { showResetDialog } = useContext(ContextProvider)
  const { t } = useTranslation()

  return (
    <SettingRow
      label={t('settings.advanced.title.resetHeroic', 'Reset Heroic')}
      labelAfter={
        <InfoTooltip
          content={t(
            'settings.advanced.resetHeroic.help',
            "This will remove all settings and caching but won't remove your installed games or your Epic credentials. Portable versions (AppImage, WinPortable, ...) of Heroic needs to be restarted manually afterwards."
          )}
          label={t('settings.advanced.title.resetHeroic', 'Reset Heroic')}
        />
      }
      description={t(
        'settings.advanced.resetHeroic.description',
        'Restores Heroic to its defaults. Installed games and store logins are kept.'
      )}
    >
      <Button
        variant="dangerSubtle"
        icon={<Icon glyph={Trash2} size="md" />}
        onClick={showResetDialog}
      >
        {t('settings.reset-heroic', 'Reset Heroic')}
      </Button>
    </SettingRow>
  )
}

export function SteamGridDbApiKey() {
  const { t } = useTranslation()
  const [value, setValue] = useState('')
  const [hasKey, setHasKey] = useState(false)
  const url = 'www.steamgriddb.com/profile/preferences/api'
  useEffect(() => {
    void window.api.steamgriddb.hasApiKey().then(setHasKey)
  }, [])

  const onChange = (newValue: string) => {
    setValue(newValue)
    void window.api.steamgriddb.setApiKey(newValue).then(() => {
      setHasKey(!!newValue)
    })
  }

  const placeholder = hasKey
    ? t(
        'settings.steamgriddb.apikey.placeholder_saved',
        'Key saved — type to replace, clear to remove'
      )
    : t(
        'settings.steamgriddb.apikey.placeholder',
        'Enter your SteamGridDB API key here'
      )

  return (
    <TextInputField
      label={t('settings.steamgriddb.apikey.title', 'SteamGridDB API key')}
      placeholder={placeholder}
      onChange={onChange}
      value={value}
      htmlId="steamgriddb-api-key"
      type="password"
      info={t(
        'settings.steamgriddb.help.description',
        'Provide your own SteamGridDB API key to enable game cover search. The key is stored encrypted when your system supports it. You can get one at {{url}}',
        { url }
      )}
    />
  )
}
