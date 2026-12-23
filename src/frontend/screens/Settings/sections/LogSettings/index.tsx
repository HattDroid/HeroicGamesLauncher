import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Icon,
  LogPanel,
  SettingsCard,
  UpdateComponent
} from 'frontend/components/UI'
import {
  Cloud,
  FolderOpen,
  LifeBuoy,
  Upload,
  MessageCircle
} from 'lucide-react'
import SettingsContext from '../../SettingsContext'
import ContextProvider from 'frontend/state/ContextProvider'
import { GameInfo } from 'common/types'
import { NEW_ISSUE_URL } from 'common/utils'
import useGlobalState from 'frontend/state/GlobalStateV2'
import classNames from 'classnames'

import type { GetLogFileArgs } from 'backend/logger/formatter'

export default function LogSettings() {
  const { t } = useTranslation()
  const { appName, runner } = useContext(SettingsContext)
  const { setUploadLogFileProps } = useGlobalState.keys('setUploadLogFileProps')
  const isInSettingsMenu = appName === 'default'

  const [logFileContent, setLogFileContent] = useState('')
  const [logFileExist, setLogFileExist] = useState(false)
  const [showLogOf, setShowLogOf] = useState<GetLogFileArgs>(
    !runner ? {} : { appName, runner }
  )
  const [refreshing, setRefreshing] = useState(true)
  const [wrapLines, setWrapLines] = useState(false)

  const { allGames, zoom, itchio, steam } = useContext(ContextProvider)

  const installedGames = useMemo<GameInfo[]>(
    () =>
      allGames
        .filter((game) => game.is_installed && game.runner !== 'steam')
        .sort((a, b) => a.title.localeCompare(b.title)),
    [allGames]
  )

  const isFetching = useRef(false)

  const getLogContent = async () => {
    if (isFetching.current) return
    isFetching.current = true
    try {
      const content = await window.api.getLogContent(showLogOf)
      setLogFileExist(!!content)
      setLogFileContent(
        content || t('setting.log.no-file', 'No log file found.')
      )
    } catch {
      setLogFileExist(false)
      setLogFileContent(
        t('setting.log.error', 'Internal error reading log file')
      )
    }
    isFetching.current = false
    setRefreshing(false)
  }

  useEffect(() => {
    void getLogContent()
    const interval = setInterval(getLogContent, 1000)
    return () => clearInterval(interval)
  }, [showLogOf])

  function showLogFileInFolder() {
    window.api.showLogFileInFolder(showLogOf)
  }

  const getLogName = () => {
    const { appName, runner } = showLogOf
    if (appName) {
      const gameTitle = installedGames.find(
        ({ app_name }) => app_name === appName
      )?.title
      return t(
        'setting.log.descriptiveNames.game-log',
        'Game log of {{gameTitle}}',
        { gameTitle }
      )
    }
    switch (runner) {
      case 'legendary':
        return t(
          'setting.log.descriptiveNames.legendary',
          'Epic Games / Legendary log'
        )
      case 'gog':
        return t('setting.log.descriptiveNames.gog', 'GOG log')
      case 'nile':
        return t('setting.log.descriptiveNames.nile', 'Amazon / Nile log')
      case 'zoom':
        return t('setting.log.descriptiveNames.zoom', 'Zoom log')
      case 'itchio':
        return t('setting.log.descriptiveNames.itchio', 'itch.io log')
      case 'steam':
        return t('setting.log.descriptiveNames.steam', 'Steam / Aurelia log')
      case 'humble-bundle':
        return t('setting.log.descriptiveNames.humble', 'Humble Bundle log')
      default:
        return t('setting.log.descriptiveNames.heroic', 'General Zero log')
    }
  }

  const logFilesToShow = useMemo<{ title: string; args: GetLogFileArgs }[]>(
    () => [
      { title: 'Zero', args: {} },
      { title: 'Epic/Legendary', args: { runner: 'legendary' } },
      { title: 'GOG', args: { runner: 'gog' } },
      { title: 'Amazon/Nile', args: { runner: 'nile' } },
      { title: 'Humble Bundle', args: { runner: 'humble-bundle' } },
      ...(zoom.username
        ? [{ title: 'Zoom', args: { runner: 'zoom' } as const }]
        : []),
      ...(itchio.username
        ? [{ title: 'itch.io', args: { runner: 'itchio' } as const }]
        : []),
      ...(steam.enabled
        ? [{ title: 'Steam/Aurelia', args: { runner: 'steam' } as const }]
        : []),
      ...installedGames.map(({ app_name, runner, title, overrides }) => ({
        title: overrides?.title || title,
        args: { appName: app_name, runner }
      }))
    ],
    [installedGames, zoom.username, itchio.username, steam.enabled]
  )

  return (
    <SettingsCard
      glyph={LifeBuoy}
      title={t('setting.log.instructions_title', 'How to report a problem?')}
      description={t(
        'setting.log.instructions',
        'Open an issue on GitHub, describe what happened and what you expected, and attach the log of the game or of the launcher.'
      )}
      className="logSettingsCard"
    >
      <div
        className={classNames('logs-wrapper', {
          'game-log': !isInSettingsMenu
        })}
      >
        {isInSettingsMenu && (
          <span className="log-buttongroup">
            {logFilesToShow.map(({ title, args }, i) => {
              const isSelected =
                args.appName === showLogOf.appName &&
                args.runner === showLogOf.runner
              return (
                <button
                  type="button"
                  key={i}
                  className={`log-buttons ${isSelected ? 'log-choosen' : ''}`}
                  onClick={() => {
                    setRefreshing(true)
                    setShowLogOf(args)
                  }}
                  title={title}
                >
                  {title}
                </button>
              )
            })}
          </span>
        )}

        {refreshing ? (
          <UpdateComponent />
        ) : (
          <LogPanel
            content={logFileContent}
            wrap={wrapLines}
            onToggleWrap={
              logFileExist ? () => setWrapLines(!wrapLines) : undefined
            }
          />
        )}
      </div>
      <span className="footerFlex">
        {logFileExist && (
          <>
            <Button
              variant="ghost"
              icon={<Icon glyph={FolderOpen} size="md" />}
              onClick={showLogFileInFolder}
              title={t('setting.log.show-in-folder', 'Show log file in folder')}
            >
              {t('setting.log.show-in-folder', 'Show log file in folder')}
            </Button>
            <Button
              variant="ghost"
              icon={<Icon glyph={Upload} size="md" />}
              onClick={() => {
                setUploadLogFileProps({
                  logFileArgs: showLogOf,
                  name: getLogName()
                })
              }}
              title={t('setting.log.upload.button', 'Upload log file')}
            >
              {t('setting.log.upload.button', 'Upload log file')}
            </Button>
            <Button
              variant="ghost"
              icon={<MessageCircle />}
              onClick={() => window.api.openExternalUrl(NEW_ISSUE_URL)}
              title={t('error.report-issue', 'Report on GitHub')}
            >
              {t('error.report-issue', 'Report on GitHub')}
            </Button>
          </>
        )}
        {isInSettingsMenu && (
          <Button
            variant="ghost"
            icon={<Icon glyph={Cloud} size="md" />}
            onClick={() =>
              useGlobalState.setState({ showUploadedLogFileList: true })
            }
            title={t('setting.log.show-uploads', 'Show uploaded log files')}
          >
            {t('setting.log.show-uploads', 'Show uploaded log files')}
          </Button>
        )}
      </span>
    </SettingsCard>
  )
}
