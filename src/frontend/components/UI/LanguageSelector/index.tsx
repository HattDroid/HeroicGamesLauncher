import { useContext } from 'react'
import { languageLabels } from 'common/languages'
import { useTranslation } from 'react-i18next'
import { configStore } from 'frontend/helpers/electronStores'
import ContextProvider from 'frontend/state/ContextProvider'
import { SelectField } from '..'
import { MenuItem } from '@mui/material'

const storage: Storage = window.localStorage

export default function LanguageSelector() {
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
