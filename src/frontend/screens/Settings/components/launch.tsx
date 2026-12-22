import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import SettingsContext from '../SettingsContext'
import useSetting from 'frontend/hooks/useSetting'
import {
  PathSelectionBox,
  SelectField,
  TextInputField
} from 'frontend/components/UI'
import { MenuItem, SelectChangeEvent } from '@mui/material'
import { LaunchOption, WrapperVariable } from 'common/types'
import { useLaunchOptions } from 'frontend/hooks/useLaunchOptions'
import {
  ColumnProps,
  TableInput
} from 'frontend/components/UI/TwoColTableInput'
import ContextProvider from 'frontend/state/ContextProvider'

export const AlternativeExe = () => {
  const { t } = useTranslation()
  const { isDefault, runner, gameInfo } = useContext(SettingsContext)

  const [targetExe, setTargetExe] = useSetting('targetExe', '')

  // Aurelia picks Steam's launch entry
  if (isDefault || runner === 'sideload' || runner === 'steam') {
    return <></>
  }

  return (
    <PathSelectionBox
      type="file"
      onPathChange={setTargetExe}
      path={targetExe}
      pathDialogTitle={t('box.select.exe', 'Select EXE')}
      pathDialogDefaultPath={gameInfo?.install.install_path}
      placeholder={targetExe || t('box.select.exe', 'Select EXE...')}
      label={t('setting.change-target-exe', 'Select an alternative EXE to run')}
      htmlId="setinstallpath"
    />
  )
}

const Script = ({
  setting,
  htmlId,
  label
}: {
  setting: 'beforeLaunchScriptPath' | 'afterLaunchScriptPath'
  htmlId: string
  label: string
}) => {
  const { t } = useTranslation()
  const { gameInfo } = useContext(SettingsContext)
  const [path, setPath] = useSetting(setting, '')
  const select = t('box.select.script', 'Select script ...')

  return (
    <PathSelectionBox
      type="file"
      onPathChange={setPath}
      path={path}
      pathDialogTitle={select}
      pathDialogDefaultPath={gameInfo?.install.install_path}
      placeholder={select}
      label={label}
      htmlId={htmlId}
    />
  )
}

export function Scripts() {
  const { t } = useTranslation()

  return (
    <>
      <Script
        setting="beforeLaunchScriptPath"
        htmlId="before-launch-script-path"
        label={t(
          'setting.before-launch-script-path',
          'Select a script to run before the game is launched'
        )}
      />
      <Script
        setting="afterLaunchScriptPath"
        htmlId="after-launch-script-path"
        label={t(
          'setting.after-launch-script-path',
          'Select a script to run after the game exits'
        )}
      />
    </>
  )
}

export const LaunchOptionSelector = ({
  showTitle = true
}: {
  showTitle?: boolean
}) => {
  const { t } = useTranslation()
  const { isDefault, appName, gameInfo } = useContext(SettingsContext)

  const defaultLaunchOption: LaunchOption = {
    type: 'basic',
    name: '',
    parameters: ''
  }

  const [lastUsedLaunchOption, setLastUsedLaunchOption] = useSetting(
    'lastUsedLaunchOption',
    defaultLaunchOption
  )

  const {
    launchOptions,
    selectedIndex,
    labelForLaunchOption,
    handleLaunchOptionChange
  } = useLaunchOptions({
    appName: appName || '',
    runner: gameInfo?.runner,
    lastUsedOption: lastUsedLaunchOption,
    onSelectionChange: (option) => {
      setLastUsedLaunchOption(option)
    },
    isInstalled: gameInfo?.is_installed
  })

  const handleSelectChange = (event: SelectChangeEvent) => {
    const value = event.target.value
    const index = Number(value)
    handleLaunchOptionChange(index)
  }

  if (isDefault || launchOptions.length <= 1) {
    return null
  }

  return (
    <div className="Field">
      {showTitle && (
        <label>{t('settings.launchOptions', 'Launch options')}</label>
      )}
      <div className="SettingsField">
        <SelectField
          htmlId="launch_options_settings"
          onChange={handleSelectChange}
          value={selectedIndex.toString()}
        >
          {selectedIndex === -1 ? (
            <MenuItem key={'-1'} value={-1}>
              {t('launch.options', 'Launch options...')}
            </MenuItem>
          ) : null}
          {launchOptions.map((option, index) => (
            <MenuItem key={index} value={index.toString()}>
              {labelForLaunchOption(option)}
            </MenuItem>
          ))}
        </SelectField>
      </div>
    </div>
  )
}

export const LauncherArgs = () => {
  const { t } = useTranslation()
  const { isDefault, runner } = useContext(SettingsContext)
  const [launcherArgs, setLauncherArgs] = useSetting('launcherArgs', '')
  const [error, setError] = useState('')

  const handleLauncherArgs = (newValue: string) => setLauncherArgs(newValue)

  useEffect(() => {
    // Aurelia accepts Steam launch lines
    if (runner === 'steam') {
      setError('')
    } else if (launcherArgs.match(/%command/)) {
      setError(
        t(
          'options.gameargs.error.command',
          'The %command% syntax from Steam is not valid as game arguments.'
        )
      )
    } else if (launcherArgs.match(/[A-Z_]+=\S/)) {
      setError(
        t(
          'options.gameargs.error.env',
          'Environment variables must be configured in the table below.'
        )
      )
    } else {
      setError('')
    }
  }, [launcherArgs, runner])

  if (isDefault) {
    return <></>
  }

  let errorDiv = <></>
  if (error) {
    errorDiv = <p className="error">{error}</p>
  }

  return (
    <TextInputField
      info={
        <>
          <span>
            {t('help.other.part4')}
            <strong>{t('help.other.part5')}</strong>
            {t('help.other.part6')}
            <strong>{` -nolauncher `}</strong>
            {t('help.other.part7')}
          </span>
        </>
      }
      label={t(
        'options.gameargs.title',
        'Game arguments (appended to game launch command)'
      )}
      htmlId="launcherArgs"
      placeholder={t('options.gameargs.placeholder')}
      value={launcherArgs}
      onChange={handleLauncherArgs}
      afterInput={<>{errorDiv}</>}
    />
  )
}

export const PreferedLanguage = () => {
  const { t } = useTranslation()
  const [languageCode, setLanguageCode] = useSetting('language', '')

  const handleLanguageCode = (newValue: string) => setLanguageCode(newValue)

  const languageInfo = (
    <>
      {t(
        'help.game_language.fallback',
        "Leave blank to use Heroic's language."
      )}
      <br />
      {t(
        'help.game_language.in_game_config',
        'Not all games support this configuration, some have in-game language setting.'
      )}
      <br />
      {t(
        'help.game_language.valid_codes',
        'Valid language codes are game-dependant.'
      )}
    </>
  )

  return (
    <TextInputField
      label={t(
        'setting.prefered_language',
        'Prefered language (language code)'
      )}
      htmlId="prefered-language"
      placeholder={t(
        'placeholder.prefered_language',
        '2-char or 4-char code (i.e.: "fr" or "pt-BR")'
      )}
      value={languageCode}
      onChange={handleLanguageCode}
      info={languageInfo}
    />
  )
}

export const WrappersTable = () => {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const isWindow = platform === 'win32'

  const [wrapperOptions, setWrapperOptions] = useSetting('wrapperOptions', [])

  if (isWindow) {
    return <></>
  }

  const getWrapperVariables = () => {
    const columns: ColumnProps[] = []
    wrapperOptions.forEach((opt) =>
      columns.push({ key: opt.exe, value: opt.args })
    )
    return columns
  }

  const onWrappersChange = (cols: ColumnProps[]) => {
    const wrappers: WrapperVariable[] = []
    cols.forEach((col) =>
      wrappers.push({ exe: col.key.trim(), args: col.value.trim() })
    )
    setWrapperOptions(wrappers)
  }

  const wrapperInfo = (
    <>
      {t(
        'options.wrapper.arguments_example',
        'Arguments example: --arg; --extra-file="file-path/ with/spaces"'
      )}
    </>
  )

  return (
    <TableInput
      label={t('options.wrapper.title', 'Wrapper command:')}
      htmlId={'wrapperOptions'}
      header={{
        key: t('options.wrapper.exe', 'Wrapper'),
        value: t('options.wrapper.args', 'Arguments')
      }}
      rows={getWrapperVariables()}
      fullFills={{ key: true, value: false }}
      onChange={onWrappersChange}
      inputPlaceHolder={{
        key: t('options.wrapper.placeHolderKey', 'New wrapper'),
        value: t('options.wrapper.placeHolderValue', 'Wrapper arguments')
      }}
      warning={
        <span className="warning">
          {`${t(
            'options.quote-args-with-spaces',
            'Warning: Make sure to quote args with spaces! E.g.: "path/with spaces/"'
          )}`}
        </span>
      }
      info={wrapperInfo}
    />
  )
}
