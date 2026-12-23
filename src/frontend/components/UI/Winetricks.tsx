import { useEffect, useState, useContext } from 'react'
import SearchBar from './SearchBar'
import { useTranslation } from 'react-i18next'
import { ProgressDialog } from './ProgressDialog'
import Button from './Button'
import SettingsContext from 'frontend/screens/Settings/SettingsContext'
import { Runner } from 'common/types'

interface SearchProps {
  allComponents: string[]
  installed: string[]
  onInstallClicked: (component: string) => void
}

function WinetricksSearch({
  allComponents,
  installed,
  onInstallClicked
}: SearchProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')

  const found =
    search.length < 2
      ? []
      : allComponents.filter(
          (component) =>
            component.includes(search) && !installed.includes(component)
        )

  const install = (component: string) => {
    setSearch('')
    onInstallClicked(component)
  }

  return (
    <SearchBar
      suggestionsListItems={found.map((component) => (
        <li key={component}>
          <span>{component}</span>
          <Button variant="primary" onClick={() => install(component)}>
            {t('winetricks.install')}
          </Button>
        </li>
      ))}
      onInputChanged={setSearch}
      value={search}
      placeholder={t('winetricks.search')}
    />
  )
}

interface Props {
  onClose: () => void
  runner: Runner
  /** Defaults to the app open in the Settings screen. */
  appName?: string
}

export default function Winetricks({
  onClose,
  runner,
  appName: appNameOverride
}: Props) {
  const { appName: settingsAppName } = useContext(SettingsContext)
  const appName = appNameOverride ?? settingsAppName
  const { t } = useTranslation()

  const [loadingInstalled, setLoadingInstalled] = useState(true)
  const [loadingAvailable, setLoadingAvailable] = useState(true)

  // keep track of all installed components for a game/app
  const [installed, setInstalled] = useState<string[]>([])
  async function listInstalled() {
    setLoadingInstalled(true)
    try {
      const components = await window.api.winetricksListInstalled(
        runner,
        appName
      )
      setInstalled(components)
    } catch {
      setInstalled([])
    }
    setLoadingInstalled(false)
  }
  useEffect(() => {
    listInstalled()
  }, [])

  const [allComponents, setAllComponents] = useState<string[]>([])
  useEffect(() => {
    async function listComponents() {
      setLoadingAvailable(true)
      try {
        const components = await window.api.winetricksListAvailable(
          runner,
          appName
        )
        setAllComponents(components)
      } catch {
        setAllComponents([])
      }
      setLoadingAvailable(false)
    }

    listComponents()
  }, [])

  // handles the installation of components
  const [installing, setInstalling] = useState(false)
  const [installingComponent, setInstallingComponent] = useState('')
  const [logs, setLogs] = useState<string[]>([])
  function install(component: string) {
    window.api.winetricksInstall(runner, appName, component)
  }

  useEffect(() => {
    // Sent with the component when one starts, and with nothing at the end
    const removeListener1 = window.api.handleWinetricksInstalling(
      (_e, component) => {
        setInstalling(!!component)
        if (component) setInstallingComponent(component)
        else void listInstalled()
      }
    )

    const removeListener2 = window.api.handleProgressOfWinetricks(
      (_e, { messages, installingComponent }) => {
        // Shows the correct state if the dialog is closed during an
        // installation and then opened again
        if (installingComponent) {
          setInstalling(messages[0] !== 'Done')
          setInstallingComponent(installingComponent)
        }
        setLogs((currentLogs) => [...currentLogs, ...messages])
      }
    )

    return () => {
      removeListener1()
      removeListener2()
    }
  }, [])

  const [guiOpen, setGuiOpen] = useState(false)
  function launchWinetricks() {
    setGuiOpen(true)
    window.api
      .callTool({
        tool: 'winetricks',
        appName,
        runner
      })
      .finally(() => setGuiOpen(false))
  }

  const dialogContent = (
    <>
      {!loadingInstalled && (
        <div className="installWrapper">
          {!installing && allComponents.length !== 0 && (
            <div className="actions">
              <WinetricksSearch
                allComponents={allComponents}
                installed={installed}
                onInstallClicked={install}
              />
              <Button
                onClick={launchWinetricks}
                variant="secondary"
              >
                {t('winetricks.openGUI')}
              </Button>
            </div>
          )}
          {loadingAvailable && <span>{t('winetricks.loading-available')}</span>}
          {!loadingAvailable && allComponents.length === 0 && (
            <span>{t('winetricks.no-components')}</span>
          )}
          {installing && (
            <p>
              {t('winetricks.installing', { component: installingComponent })}
            </p>
          )}
        </div>
      )}

      <div className="installedWrapper">
        <b>{t('winetricks.installed')}</b>
        {loadingInstalled && <span>{t('winetricks.loading')}</span>}
        {!loadingInstalled && installed.length === 0 && (
          <span>{t('winetricks.nothingYet')}</span>
        )}
        {!loadingInstalled && <span>{installed.join(', ')}</span>}
      </div>
    </>
  )

  return (
    <ProgressDialog
      title="Winetricks"
      progress={logs}
      onClose={onClose}
      hideProgress={
        !guiOpen && !installing && !loadingInstalled && !loadingAvailable
      }
    >
      {dialogContent}
    </ProgressDialog>
  )
}
