import './index.scss'

import ContextProvider from 'frontend/state/ContextProvider'
import {
  Alert,
  Button,
  Icon,
  PageHeader,
  Panel,
  Table,
  Tabs,
  Tooltip,
  type TableColumn
} from 'frontend/components/UI'
import { formatReleaseDate } from './formatReleaseDate'

import { useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { wineDownloaderInfoStore } from 'frontend/helpers/electronStores'
import { RefreshCw, Settings } from 'lucide-react'
import type { Type, WineVersionInfo } from 'common/types'
import SearchBar from 'frontend/components/UI/SearchBar'
import WineManagerSettingsModal from './WineManagerSettingsModal'
import { VersionActions, VersionSize } from './versions'
import { hasHelp } from 'frontend/hooks/hasHelp'
import useGlobalState from 'frontend/state/GlobalStateV2'

const getReleases = () => wineDownloaderInfoStore.get('wine-releases', [])

export default function WineManager() {
  const { t, i18n } = useTranslation()

  hasHelp(
    'wineManager',
    t('help.title.wineManager', 'Wine manager'),
    <p>
      {t(
        'help.content.wineManager',
        'Install different versions of Wine, Proton, Crossover, etc.'
      )}
    </p>
  )

  const { platform, isIntelMac } = useContext(ContextProvider)
  const isLinux = platform === 'linux'
  const { refreshingWineVersions, refreshWineVersions } = useGlobalState.keys(
    'refreshingWineVersions',
    'refreshWineVersions'
  )

  const repositories: [Type, explanation: string][] = isLinux
    ? [
        [
          'Proton-CachyOS',
          t(
            'wineExplanation.proton-cachyos',
            'Proton-CachyOS is a Proton variant maintaned by the CachyOS team. It includes extra tools like DXVK-Sarek and D7VK.'
          )
        ],
        [
          'GE-Proton',
          t(
            'wineExplanation.proton-ge',
            'GE-Proton is a Proton variant created by Glorious Eggroll. It is meant to be used along with the umu launcher (default in Heroic).'
          )
        ]
      ]
    : [
        [
          'Game-Porting-Toolkit',
          t(
            'wineExplanation.gpt',
            'Game Porting Toolkit is developed by Apple and it is recommended for Apple Silicon macs with the M1+ chips and works best for newer games that use DX12.'
          )
        ],
        [
          'Wine-Crossover',
          t(
            'wineExplanation.wine-crossover',
            'Wine-Crossover is based on the Crossover OpenSource Wine project and is recommended for Intel macs and for DX11 or older games.'
          )
        ],
        [
          'Wine-Staging-macOS',
          t(
            'wineExplanation.wine-staging-macos',
            'Wine-Staging-macOS is based on the mainline Wine project and is recommended for Intel macs and for DX11 or older games, especially when paired with the DXMT tool.'
          )
        ]
      ]

  const [repository, setRepository] = useState<string>(
    repositories[!isLinux && isIntelMac ? 1 : 0][0]
  )
  const [releases, setReleases] = useState(getReleases)
  const [search, setSearch] = useState('')
  const [showSettingsModal, setShowSettingsModal] = useState(false)

  useEffect(
    () =>
      window.api.handleWineVersionsUpdated(() => setReleases(getReleases())),
    []
  )

  const query = search.toLowerCase()
  const shownReleases = releases.filter(
    ({ type, version }) =>
      type === repository && version.toLowerCase().includes(query)
  )

  const columns: TableColumn<WineVersionInfo>[] = useMemo(
    () => [
      {
        key: 'version',
        header: t('info.version', 'Wine version'),
        width: '40%',
        render: (wineVersion) => (
          <Tooltip content={t('wine.notes', 'Notes')} asChild>
            <button
              type="button"
              className="WineManager__version"
              onClick={() =>
                window.api.openWebviewPage(wineVersion.release_notes_link)
              }
            >
              {wineVersion.version}
            </button>
          </Tooltip>
        )
      },
      {
        key: 'date',
        header: t('wine.release', 'Release date'),
        width: '22%',
        collapseOnNarrow: true,
        className: 'WineManager__date',
        render: (wineVersion) =>
          formatReleaseDate(wineVersion.date, i18n.language)
      },
      {
        key: 'size',
        header: t('wine.size', 'Size'),
        width: '20%',
        render: (wineVersion) => <VersionSize {...wineVersion} />
      },
      {
        key: 'actions',
        header: t('wine.actions', 'Action'),
        width: '18%',
        align: 'end',
        render: (wineVersion) => (
          <VersionActions wineVersion={wineVersion} />
        )
      }
    ],
    [t, i18n.language]
  )

  return (
    <div className="WineManager">
      <PageHeader
        title={t('wine.manager.title', 'Wine manager')}
        description={t(
          'wine.manager.subtitle',
          'Download and manage the Wine, Proton and CrossOver builds Heroic can use'
        )}
        actions={
          <>
            <SearchBar
              placeholder={t('wine.manager.search', 'Search versions...')}
              value={search}
              onInputChanged={setSearch}
            />
            <Tooltip content={t('generic.library.refresh', 'Refresh library')}>
              <Button
                variant="ghost"
                aria-label={t('generic.library.refresh', 'Refresh library')}
                onClick={() => refreshWineVersions(true)}
                icon={
                  <Icon
                    glyph={RefreshCw}
                    className={
                      refreshingWineVersions ? 'lucide-spin' : undefined
                    }
                  />
                }
              />
            </Tooltip>
            {isLinux && (
              <Tooltip content={t('wine.manager.settings', 'Settings')}>
                <Button
                  variant="ghost"
                  aria-label={t('wine.manager.settings', 'Settings')}
                  onClick={() => setShowSettingsModal(true)}
                  icon={<Icon glyph={Settings} />}
                />
              </Tooltip>
            )}
          </>
        }
      />

      <Tabs
        items={repositories.map(([type]) => ({ value: type, label: type }))}
        value={repository}
        onChange={(type) => {
          setRepository(type)
          setSearch('')
        }}
        aria-label={t('wine.manager.title', 'Wine manager')}
        gamepadNavigation
      />

      <Alert variant="info">
        {repositories.find(([type]) => type === repository)?.[1]}
      </Alert>

      <Panel padding="none" className="WineManager__panel">
        <Table
          columns={columns}
          rows={shownReleases}
          rowKey={(wineVersion) => wineVersion.version}
          caption={t('wine.manager.title', 'Wine manager')}
          loading={refreshingWineVersions}
          empty={
            search
              ? t(
                  'wine.manager.no-results',
                  'No Wine versions match your search.'
                )
              : t(
                  'wine.manager.not-found',
                  'No Wine versions found. Please click the refresh icon to try again.'
                )
          }
        />
      </Panel>

      {showSettingsModal && (
        <WineManagerSettingsModal onClose={() => setShowSettingsModal(false)} />
      )}
    </div>
  )
}
