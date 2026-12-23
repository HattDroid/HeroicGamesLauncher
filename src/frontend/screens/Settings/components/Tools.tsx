import { useContext, useState } from 'react'

import { useTranslation } from 'react-i18next'
import { getGameInfo } from 'frontend/helpers'

import SettingsContext from '../SettingsContext'
import ContextProvider from 'frontend/state/ContextProvider'
import { Button, SettingRow, Winetricks } from 'frontend/components/UI'

export default function Tools() {
  const { t } = useTranslation()
  const [running, setRunning] = useState({ winecfg: false, runExe: false })
  const [showWinetricks, setShowWinetricks] = useState(false)
  const { appName, runner, isDefault } = useContext(SettingsContext)
  const { platform } = useContext(ContextProvider)
  const isWindows = platform === 'win32'

  if (isDefault || isWindows || !runner) {
    return <></>
  }

  const callTool = async (tool: 'winecfg' | 'runExe', exe?: string) => {
    setRunning((state) => ({ ...state, [tool]: true }))
    try {
      await window.api.callTool({ tool, exe, appName, runner })
    } finally {
      setRunning((state) => ({ ...state, [tool]: false }))
    }
  }

  const handleRunExe = async () => {
    const gameInfo = await getGameInfo(appName, runner)
    if (!gameInfo) return

    const exe = await window.api.openDialog({
      buttonLabel: t('box.select.button'),
      properties: ['openFile'],
      title: t('box.runexe.title'),
      defaultPath:
        gameInfo.runner === 'sideload'
          ? undefined
          : gameInfo.install.install_path
    })
    if (exe) await callTool('runExe', exe)
  }

  return (
    <>
      {showWinetricks && (
        <Winetricks onClose={() => setShowWinetricks(false)} runner={runner} />
      )}

      <SettingRow
        label="Winecfg"
        description={t('setting.winecfg.description')}
      >
        <Button
          data-testid="wineCFG"
          variant="secondary"
          disabled={running.winecfg}
          onClick={() => callTool('winecfg')}
        >
          {running.winecfg
            ? t('setting.tools.running')
            : t('setting.tools.open')}
        </Button>
      </SettingRow>

      <SettingRow
        label="Winetricks"
        description={t('setting.winetricks.description')}
      >
        <Button
          data-testid="wineTricks"
          variant="secondary"
          onClick={() => setShowWinetricks(true)}
        >
          {t('setting.tools.open')}
        </Button>
      </SettingRow>

      <SettingRow
        label={t('setting.runexe.title')}
        description={t('setting.runexe.description')}
      >
        <Button
          variant="secondary"
          disabled={running.runExe}
          onClick={handleRunExe}
        >
          {running.runExe
            ? t('setting.tools.running')
            : t('setting.tools.selectExe')}
        </Button>
      </SettingRow>
    </>
  )
}
