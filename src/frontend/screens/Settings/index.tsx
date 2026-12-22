import './index.scss'

import React, {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from 'react'

import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import ContextMenu from '../Library/components/ContextMenu'
import SettingsContext from './SettingsContext'
import SettingsSearch from './components/SettingsSearch'
import type { ResolvedSettingsSearchEntry } from './search'
import LogSettings from './sections/LogSettings'
import FooterInfo from './sections/FooterInfo'
import GeneralSettings from './sections/GeneralSettings'
import GamesSettings from './sections/GamesSettings'
import GamepadSettings from './sections/GamepadSettings'
import RunnersSettings from './sections/RunnersSettings'
import AdvancedSettings from './sections/AdvancedSettings'
import SystemInfo from './sections/SystemInfo'
import ImportExportSettings from './sections/ImportExportSettings'
import {
  Button,
  Icon,
  NavList,
  PageHeader,
  Tabs,
  UpdateComponent
} from 'frontend/components/UI'
import type { TabItem } from 'frontend/components/UI/Tabs'
import useMediaQuery from 'frontend/hooks/useMediaQuery'
import {
  beginSettingsGamepadFocus,
  focusFirstSettingsControl,
  isSettingsFocusTakeover
} from 'frontend/helpers/settingsFocus'
import { isGamepadConnected } from 'frontend/helpers/gamepad'
import {
  ArchiveRestore,
  Boxes,
  Copy,
  FileText,
  Gamepad2,
  Joystick,
  MonitorCog,
  SlidersHorizontal,
  Wrench
} from 'lucide-react'
import ContextProvider from 'frontend/state/ContextProvider'
import useSettingsContext from 'frontend/hooks/useSettingsContext'
import { hasHelp } from 'frontend/hooks/hasHelp'
import { ContentCopy, FileOpen } from '@mui/icons-material'

function Settings() {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const navigate = useNavigate()
  const isNarrow = useMediaQuery('(max-width: 1100px)')
  const userTookOverFocus = useRef(false)
  const lastEntryKey = useRef('')
  const isWin = platform === 'win32'

  const [isCopiedToClipboard, setCopiedToClipboard] = useState(false)
  const [searchTarget, setSearchTarget] =
    useState<ResolvedSettingsSearchEntry | null>(null)
  const settingsWrapperRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isCopiedToClipboard) return
    const timer = setTimeout(() => setCopiedToClipboard(false), 3000)
    return () => clearTimeout(timer)
  }, [isCopiedToClipboard])

  const { type = 'general' } = useParams()
  const appName = 'default'
  const isLogSettings = type === 'log'
  const isSystemInfo = type === 'systeminfo'
  const showSettingsSearch = [
    'general',
    'gamepad',
    'runners',
    'advanced',
    'games_settings'
  ].includes(type)

  const contextValues = useSettingsContext({ appName })
  const currentConfig = contextValues?.config

  // The sticky stack depends on real header/sidebar sizes: the header can wrap
  // and the narrow navigation can grow to several rows.
  useLayoutEffect(() => {
    const wrapper = settingsWrapperRef.current
    if (!wrapper) return

    const header = wrapper.querySelector<HTMLElement>('.headerTitle')
    const sidebar = wrapper.querySelector<HTMLElement>('.settingsSidebar')
    const searchRow = wrapper.querySelector<HTMLElement>('.settingsSearchRow')

    const update = () => {
      const headerHeight = header?.getBoundingClientRect().height ?? 0
      const paneOffset = isNarrow
        ? (sidebar?.getBoundingClientRect().height ?? 0)
        : (searchRow?.getBoundingClientRect().height ?? 0)

      wrapper.style.setProperty('--settings-sticky-header', `${headerHeight}px`)
      wrapper.style.setProperty(
        '--settings-sticky-tabs',
        `${headerHeight + paneOffset}px`
      )
    }

    update()

    const observer = new ResizeObserver(update)
    if (header) observer.observe(header)
    if (sidebar) observer.observe(sidebar)
    if (searchRow) observer.observe(searchRow)

    return () => observer.disconnect()
  }, [isNarrow, type, currentConfig])

  useEffect(() => {
    if (!searchTarget || type !== searchTarget.tab) return

    const timeout = window.setTimeout(() => {
      const rowSelector =
        '.SettingRow, .selectFieldWrapper, .Field, .customCSSField, .SettingsCard'
      const control = searchTarget.id
        ? document.getElementById(searchTarget.id)
        : null
      let row = control?.closest<HTMLElement>(rowSelector)

      if (!row) {
        const title = t(searchTarget.titleKey).trim()
        const label = Array.from(
          document.querySelectorAll<HTMLElement>(
            '.SettingRow__label, .selectFieldWrapper > label, .customCSSLabel, .settingsSectionTitle, .SettingsCard__title'
          )
        ).find((element) => element.textContent?.trim() === title)
        row = label?.closest<HTMLElement>(rowSelector)
      }

      if (!row) {
        const section = t(searchTarget.sectionKey).trim()
        const cardTitle = Array.from(
          document.querySelectorAll<HTMLElement>('.SettingsCard__title')
        ).find((element) => element.textContent?.trim() === section)
        row = cardTitle?.closest<HTMLElement>('.SettingsCard')
      }

      if (row) {
        row.scrollIntoView({
          block: 'center',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)')
            .matches
            ? 'auto'
            : 'smooth'
        })
        row.classList.add('SettingsSearchTarget')
        const focusable =
          row.querySelector<HTMLElement>('[role="combobox"]') ??
          control ??
          row.querySelector<HTMLElement>('input, select, textarea, button')
        focusable?.focus({ preventScroll: true })
        window.setTimeout(
          () => row?.classList.remove('SettingsSearchTarget'),
          2000
        )
      }

      setSearchTarget(null)
    }, 60)

    return () => window.clearTimeout(timeout)
  }, [searchTarget, type, t])

  const helpContent = t(
    'help.content.settingsDefault',
    'Shows all settings of Heroic and defaults for games.'
  )

  hasHelp(
    'settings',
    t('help.title.settings', 'Settings'),
    <p>{helpContent}</p>
  )

  useEffect(() => {
    let cancelFocus: (() => void) | undefined

    // A new route or app is a new entry: the takeover only silences the entry
    // the user interrupted, not the next one.
    const entryKey = `${type}:${appName}`
    if (lastEntryKey.current !== entryKey) {
      lastEntryKey.current = entryKey
      userTookOverFocus.current = false
    }

    const focusOnGamepadEntry = () => {
      const active = document.activeElement as HTMLElement | null
      const gamepadActive = document.body.classList.contains('gamepad-active')
      const bodyFocused =
        !active ||
        active === document.body ||
        active === document.documentElement ||
        active.id === 'app'
      const start = beginSettingsGamepadFocus({
        gamepadActive,
        gamepadConnected: isGamepadConnected(),
        bodyFocused,
        userTookOver: userTookOverFocus.current,
        clearTakeOver: () => {
          userTookOverFocus.current = false
        },
        isTakenOver: () => userTookOverFocus.current,
        focusFirst: focusFirstSettingsControl,
        getActiveElement: () => document.activeElement as HTMLElement | null,
        isGamepadActive: () =>
          document.body.classList.contains('gamepad-active'),
        beforeRetry: () => {
          cancelFocus?.()
          document.body.classList.add('gamepad-active')
        }
      })
      if (!start) return
      cancelFocus = start
    }

    const markTakeover = (source: 'pointer' | 'keyboard') => {
      if (
        isSettingsFocusTakeover(
          source,
          document.body.classList.contains('gamepad-active')
        )
      ) {
        userTookOverFocus.current = true
      }
    }

    const markPointerTakeover = () => markTakeover('pointer')
    const markKeyboardTakeover = () => markTakeover('keyboard')

    focusOnGamepadEntry()
    // A controller connected after this screen loaded still gets the same
    // behaviour, as long as the user has not focused something else.
    window.addEventListener('gamepadconnected', focusOnGamepadEntry)
    window.addEventListener('pointerdown', markPointerTakeover, true)
    window.addEventListener('keydown', markKeyboardTakeover, true)

    return () => {
      cancelFocus?.()
      window.removeEventListener('gamepadconnected', focusOnGamepadEntry)
      window.removeEventListener('pointerdown', markPointerTakeover, true)
      window.removeEventListener('keydown', markKeyboardTakeover, true)
    }
  }, [type, appName, currentConfig])

  // render `loading` while we fetch the settings
  if (!contextValues) return <UpdateComponent />

  const title = t('globalSettings', 'Global settings')

  const sections: (TabItem<string> & { description: string })[] = [
    {
      value: 'general',
      label: t('settings.navbar.general', 'General'),
      description: t(
        'settings.pageSubtitle.general',
        'Configure your launcher preferences'
      ),
      glyph: SlidersHorizontal
    },
    {
      value: 'games_settings',
      label: t('settings.navbar.games_settings_defaults', 'Game defaults'),
      description: t(
        'settings.pageSubtitle.games_settings_defaults',
        'Defaults applied to newly installed games'
      ),
      glyph: Gamepad2
    },
    {
      value: 'runners',
      label: t('settings.navbar.runners', 'Runners'),
      description: t(
        'settings.pageSubtitle.runners',
        'Store integrations and runner-specific options'
      ),
      glyph: Boxes
    },
    {
      value: 'gamepad',
      label: t('settings.navbar.gamepad', 'Gamepad'),
      description: t(
        'settings.pageSubtitle.gamepad',
        'Controller navigation, deadzone and button mapping'
      ),
      glyph: Joystick
    },
    {
      value: 'advanced',
      label: t('settings.navbar.advanced', 'Advanced'),
      description: t(
        'settings.pageSubtitle.advanced',
        'Behaviour, experimental features and maintenance'
      ),
      glyph: Wrench
    },
    {
      value: 'systeminfo',
      label: t('settings.navbar.systemInformation', 'System information'),
      description: t(
        'settings.pageSubtitle.systeminfo',
        'Your hardware and the versions Heroic runs'
      ),
      glyph: MonitorCog
    },
    {
      value: 'log',
      label: t('settings.navbar.log', 'Log'),
      description: t(
        'settings.pageSubtitle.log',
        'Read and share Heroic logs'
      ),
      glyph: FileText
    },
    {
      value: 'importexport',
      label: t('settings.navbar.importExport', 'Import / Export'),
      description: t(
        'settings.pageSubtitle.importExport',
        'Back up or restore your Heroic setup'
      ),
      glyph: ArchiveRestore
    }
  ].filter(({ value }) => !isWin || value !== 'games_settings')
  const page = sections.find(({ value }) => value === type)

  const handleSearchSelect = (entry: ResolvedSettingsSearchEntry) => {
    setSearchTarget(entry)
    if (entry.tab !== type) {
      navigate(`/settings/${entry.tab}`)
    }
  }

  const copySettingsToClipboard = () => {
    if (isSystemInfo) {
      window.api.systemInfo.copyToClipboard()
    } else {
      window.api.clipboardWriteText(
        JSON.stringify({ appName, title, ...currentConfig }, null, 2)
      )
    }
    setCopiedToClipboard(true)
  }

  const systemInfoCopyButton = (
    <Button
      variant={isCopiedToClipboard ? 'primary' : 'ghost'}
      size="sm"
      icon={<Icon glyph={Copy} size="md" />}
      onClick={copySettingsToClipboard}
    >
      {isCopiedToClipboard
        ? t('settings.copiedToClipboard', 'Copied to clipboard!')
        : t('settings.systemInformation.copyToClipboard', 'Copy to clipboard')}
    </Button>
  )

  const settingsSearchRow = showSettingsSearch ? (
    <div className="settingsSearchRow">
      <SettingsSearch onSelect={handleSearchSelect} />
    </div>
  ) : null

  return (
    <ContextMenu
      items={[
        {
          label: t(
            'settings.copyToClipboard',
            'Copy all settings to clipboard'
          ),
          onclick: copySettingsToClipboard,
          show: !isLogSettings,
          icon: <ContentCopy />
        },
        {
          label: t('settings.open-config-file', 'Open config file'),
          onclick: () => window.api.showConfigFileInFolder(appName),
          show: !isLogSettings,
          icon: <FileOpen />
        }
      ]}
    >
      <SettingsContext.Provider value={contextValues}>
        <div className={`Settings ${type}`}>
          <div role="list" className="settingsWrapper" ref={settingsWrapperRef}>
            <PageHeader
              backTo="/library"
              backLabel={t('button.backToLibrary', 'Back to library')}
              title={page?.label}
              description={page?.description}
              className="headerTitle"
              actions={isSystemInfo ? systemInfoCopyButton : undefined}
            />

            <div className="settingsLayout">
              <div className="settingsSidebar">
                {isNarrow ? (
                  <>
                    <Tabs
                      items={sections}
                      value={type}
                      onChange={(value) => navigate(`/settings/${value}`)}
                      aria-label={t('Settings', 'Settings')}
                      className="settingsNav settingsNav--tabs"
                      idPrefix="settings-nav"
                      activation="manual"
                      gamepadNavigation
                    />
                    {settingsSearchRow}
                  </>
                ) : (
                  <NavList
                    items={sections.map(({ value, label, glyph }) => ({
                      to: `/settings/${value}`,
                      label,
                      glyph
                    }))}
                    className="settingsNav"
                    aria-label={t('Settings', 'Settings')}
                  />
                )}
              </div>
              <div
                className="settingsPane"
                id={isNarrow ? `settings-navpanel-${type}` : undefined}
                role={isNarrow ? 'tabpanel' : undefined}
                aria-labelledby={isNarrow ? `settings-nav-${type}` : undefined}
              >
                {!isNarrow && settingsSearchRow}
                {type === 'general' && <GeneralSettings />}
                {type === 'games_settings' && (
                  <GamesSettings
                    initialTab={
                      searchTarget?.tab === 'games_settings'
                        ? searchTarget.panel
                        : undefined
                    }
                  />
                )}
                {type === 'gamepad' && <GamepadSettings />}
                {type === 'runners' && <RunnersSettings />}
                {type === 'advanced' && (
                  <AdvancedSettings
                    copiedToClipboard={isCopiedToClipboard}
                    onCopySettings={copySettingsToClipboard}
                  />
                )}
                {isLogSettings && <LogSettings />}
                {isSystemInfo && <SystemInfo />}
                {type === 'importexport' && <ImportExportSettings />}
                <FooterInfo />
              </div>
            </div>
          </div>
        </div>
      </SettingsContext.Provider>
    </ContextMenu>
  )
}

export default React.memo(Settings)
