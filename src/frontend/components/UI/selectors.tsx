import { languageLabels } from 'common/languages'
import { configStore } from 'frontend/helpers/electronStores'
import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import { SelectField, PathSelectionBox } from '.'
import { AppSettings } from 'common/types'
import { writeConfig } from 'frontend/helpers'
import { DEFAULT_THEME, defaultThemes } from 'frontend/helpers/themes'
import { hasHelp } from 'frontend/hooks'
import { MenuItem } from '@mui/material'

const storage: Storage = window.localStorage

export function LanguageSelector() {
  const { t, i18n } = useTranslation()
  const { language, setLanguage } = useContext(ContextProvider)
  const currentLanguage = language || i18n.language || 'en'

  const handleChangeLanguage = (newLanguage: string) => {
    window.api.changeLanguage(newLanguage)
    storage.setItem('language', newLanguage)
    configStore.set('language', newLanguage)
    i18n.changeLanguage(newLanguage)
    setLanguage(newLanguage)
  }

  return (
    <SelectField
      htmlId="languageSelector"
      onChange={(event) => handleChangeLanguage(event.target.value)}
      value={currentLanguage}
      label={t('setting.language', 'Choose app language')}
      extraClass="languageSelector"
    >
      {Object.entries(languageLabels).map(([lang, label]) => (
        <MenuItem key={lang} value={lang}>
          {label}
        </MenuItem>
      ))}
    </SelectField>
  )
}

export const ThemeSelector = () => {
  const { theme, setTheme } = useContext(ContextProvider)
  const { t } = useTranslation()
  const [appConfig, setAppConfig] = useState<AppSettings | null>(null)
  const [themesPath, setThemesPath] = useState('')
  const [themes, setThemes] = useState<string[]>(Object.keys(defaultThemes))
  const selectedTheme = themes.includes(theme) ? theme : DEFAULT_THEME
  const themeLabel = (key: string) => defaultThemes[key] || key
  const isHexa = (key: string) => key.startsWith('heroicHexa')
  // Hexa themes first, rest alphabetical
  const sortedThemes = [...themes].sort(
    (a, b) =>
      Number(isHexa(b)) - Number(isHexa(a)) ||
      themeLabel(a).localeCompare(themeLabel(b))
  )

  hasHelp(
    'customThemesPath',
    t('setting.custom_themes_path', 'Custom themes path'),
    <p>{t('help.content.customThemesPath', 'Check our wiki.')}</p>
  )

  // load themes from the custom themes path
  const loadThemes = async () => {
    const themes = await window.api.getCustomThemes()
    setThemes([...Object.keys(defaultThemes), ...themes])
  }

  // update config, update component state, reload themes
  const updatePath = async (path: string) => {
    if (!appConfig) {
      return
    }

    const newAppConfig = { ...appConfig, customThemesPath: path }
    setThemesPath(path)
    await writeConfig({ appName: 'default', config: newAppConfig })
    setAppConfig(newAppConfig)
    loadThemes()
  }

  useEffect(() => {
    const getPath = async () => {
      const config = await window.api.requestAppSettings()
      setAppConfig(config)
      setThemesPath(config.customThemesPath || '')
      loadThemes()
    }

    getPath()
  }, [])

  return (
    <>
      <SelectField
        htmlId="theme_selector"
        label={t('setting.select_theme', 'Select theme')}
        onChange={(event) => setTheme(event.target.value)}
        value={selectedTheme}
      >
        {sortedThemes.map((key) => (
          <MenuItem key={key} value={key}>
            {themeLabel(key)}
          </MenuItem>
        ))}
      </SelectField>

      <PathSelectionBox
        label={t('setting.custom_themes_path', 'Custom themes path')}
        htmlId="custom_themes_path"
        placeholder={t(
          'placeholder.custom_themes_path',
          'Select the path to look for custom CSS files'
        )}
        path={themesPath}
        onPathChange={updatePath}
        pathDialogTitle={t('box.default-install-path')}
        type="directory"
        info={
          <>
            {t(
              'help.custom_themes_path',
              'Do not use CSS files from untrusted sources.'
            )}{' '}
            <a
              className="link"
              onClick={() => window.api.openCustomThemesWiki()}
            >
              {t(
                'help.custom_themes_wiki',
                'Check the Wiki for more details on adding custom themes. Click here.'
              )}
            </a>
          </>
        }
      />
    </>
  )
}
