import type {
  HeroicBackupStageId,
  HeroicBackupDiscoveryResult,
  HeroicBackupValidationReport,
  HeroicApplyResult
} from 'common/types/importExport'
import type { TFunction } from 'i18next'
import {
  Button,
  Alert,
  PathSelectionBox,
  Table,
  TextInputField
} from 'frontend/components/UI'
import { useEffect, useState, type ReactNode } from 'react'
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile'
import { formatSize } from 'common/format'
import { useDisplayUnits } from 'frontend/state/DisplayUnits'
import { ToggleSwitch, Checkbox } from 'frontend/components/UI/fields'
import type { Runner } from 'common/types'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import classNames from 'classnames'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import DownloadingIcon from '@mui/icons-material/Downloading'

export function stageLabels(
  t: TFunction<'translation'>
): Record<HeroicBackupStageId, string> {
  return {
    globalSettings: t('import-export.stage.globalSettings', 'Global settings'),
    perGameSettings: t(
      'import-export.stage.perGameSettings',
      'Per-game settings'
    ),
    playtime: t('import-export.stage.playtime', 'Playtime and play history'),
    credentials: t('import-export.stage.credentials', 'Store logins'),
    libraryCache: t(
      'import-export.stage.libraryCache',
      'Installed games and library'
    ),
    sideloadLibrary: t(
      'import-export.stage.sideloadLibrary',
      'Sideloaded games'
    ),
    wineMetadata: t(
      'import-export.stage.wineMetadata',
      'Wine / Proton versions'
    ),
    categories: t('import-export.stage.categories', 'Custom categories')
  }
}

export const ALL_STAGES: HeroicBackupStageId[] = [
  'globalSettings',
  'perGameSettings',
  'playtime',
  'credentials',
  'libraryCache',
  'sideloadLibrary',
  'wineMetadata',
  'categories'
]

export function timestampedBackupName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const y = now.getFullYear()
  const m = pad(now.getMonth() + 1)
  const d = pad(now.getDate())
  const hh = pad(now.getHours())
  const mm = pad(now.getMinutes())
  const ss = pad(now.getSeconds())
  return `heroic-backup-${y}-${m}-${d}_${hh}-${mm}-${ss}.zip`
}

type PathAction = 'browse' | 'ignore' | 'skip' | 'download' | 'default-prefix'

export interface PathChoice {
  installAction: PathAction
  installOverride?: string
  prefixAction: PathAction
  prefixOverride?: string
}

export function runnerLabel(
  runner: Runner,
  t: TFunction<'translation'>
): string {
  switch (runner) {
    case 'legendary':
      return 'Epic Games'
    case 'gog':
      return 'GOG'
    case 'nile':
      return 'Amazon'
    case 'itchio':
      return 'itch.io'
    case 'zoom':
      return 'ZOOM'
    case 'steam':
      return 'Steam'
    default:
      return t('import-export.sideloaded', 'Sideloaded')
  }
}

export function StatusPill({
  status,
  children
}: {
  status: 'info' | 'warning' | 'missing'
  children: React.ReactNode
}) {
  return (
    <span className={classNames('ImportExportWizard__pill', `is-${status}`)}>
      {children}
    </span>
  )
}

export function PathActionRow({
  label,
  currentPath,
  action,
  override,
  actions,
  onAction
}: {
  label: string
  currentPath: string
  action: PathAction
  override?: string
  actions: PathAction[]
  onAction: (action: PathAction, path?: string) => void
}) {
  const { t } = useTranslation()

  const labels: Record<PathAction, string> = {
    browse: t('import-export.action.browse', 'Browse'),
    ignore: t('import-export.action.ignore', 'Keep'),
    skip: t('import-export.action.skip', 'Skip game'),
    download: t('import-export.action.download', 'Download missing'),
    'default-prefix': t(
      'import-export.action.defaultPrefix',
      'Use default prefix'
    )
  }

  async function pickPath() {
    const picked = await window.api.openDialog({
      properties: ['openDirectory'],
      title: label
    })
    if (typeof picked === 'string') {
      onAction('browse', picked)
    }
  }

  return (
    <div className="ImportExportWizard__pathRow">
      <div className="ImportExportWizard__pathLabel">{label}</div>
      <div className="ImportExportWizard__pathValue">
        <code>{override ?? currentPath}</code>
      </div>
      <div className="ImportExportWizard__pathActions">
        {actions.map((name) => (
          <Button
            key={name}
            variant={action === name ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => (name === 'browse' ? pickPath() : onAction(name))}
          >
            {labels[name]}
          </Button>
        ))}
      </div>
    </div>
  )
}

interface StepPickFileProps {
  filePath: string
  onPick: (path: string) => void
  validating: boolean
  error: string | null
}

export function StepPickFile({
  filePath,
  onPick,
  validating,
  error
}: StepPickFileProps) {
  const { t } = useTranslation()
  const units = useDisplayUnits((state) => state.units)
  const [discovery, setDiscovery] =
    useState<HeroicBackupDiscoveryResult | null>(null)
  const [scanning, setScanning] = useState(true)

  useEffect(() => {
    let cancelled = false
    setScanning(true)
    window.api
      .listHeroicBackups()
      .then((result) => {
        if (!cancelled) setDiscovery(result)
      })
      .catch(() => {
        if (!cancelled) setDiscovery(null)
      })
      .finally(() => {
        if (!cancelled) setScanning(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section>
      <h3 className="ImportExportWizard__heading">
        {t('import-export.step1.title', 'Select a backup file to import')}
      </h3>
      <p className="ImportExportWizard__hint">
        {t(
          'import-export.step1.hint',
          'Pick a Heroic backup archive (.zip) previously exported from Heroic. Backups in your default folder are listed below.'
        )}
      </p>

      {!scanning && discovery && (
        <div className="ImportExportWizard__discovered">
          <div className="ImportExportWizard__discoveredHeader">
            <span>
              {t('import-export.step1.found', 'Backups found in {{folder}}', {
                folder: discovery.directory
              })}
            </span>
          </div>
          {discovery.backups.length > 0 ? (
            <ul className="ImportExportWizard__backupList">
              {discovery.backups.map((backup) => (
                <li key={backup.path}>
                  <button
                    type="button"
                    className={classNames('ImportExportWizard__backupRow', {
                      'is-selected': backup.path === filePath
                    })}
                    onClick={() => onPick(backup.path)}
                    disabled={validating}
                    title={backup.path}
                  >
                    <InsertDriveFileIcon fontSize="small" />
                    <span className="ImportExportWizard__backupMeta">
                      <span className="ImportExportWizard__backupName">
                        {backup.fileName}
                      </span>
                      <span className="ImportExportWizard__backupSub">
                        {new Date(backup.modifiedAt).toLocaleString()} ·{' '}
                        {formatSize(backup.size, units)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ImportExportWizard__hint">
              {t(
                'import-export.step1.none',
                'No Heroic backups found in this folder. You can still browse for one.'
              )}
            </p>
          )}
        </div>
      )}

      <PathSelectionBox
        htmlId="heroic-import-file"
        type="file"
        onPathChange={onPick}
        path={filePath}
        placeholder={t(
          'import-export.step1.placeholder',
          'No backup file selected'
        )}
        pathDialogTitle={t(
          'import-export.pick-backup',
          'Choose a Heroic backup archive'
        )}
        pathDialogFilters={[{ name: 'Heroic backup', extensions: ['zip'] }]}
        noDeleteButton
        disabled={validating}
      />
      {validating && (
        <p className="ImportExportWizard__hint">
          {t('import-export.validating', 'Validating...')}
        </p>
      )}
      {error && <Alert variant="error">{error}</Alert>}
    </section>
  )
}

interface StepSummaryProps {
  validation: HeroicBackupValidationReport
  currentPlatform: string
}

function platformName(platform: string): string {
  if (platform === 'darwin') return 'macOS'
  if (platform === 'win32') return 'Windows'
  return 'Linux'
}

export function StepSummary({ validation, currentPlatform }: StepSummaryProps) {
  const { t } = useTranslation()
  const { manifest, platformMatches, formatSupported, warnings, errors } =
    validation
  const created = new Date(manifest.createdAt).toLocaleString()

  const rows: { key: string; label: string; value: ReactNode }[] = [
    {
      key: 'created',
      label: t('import-export.created', 'Created'),
      value: created
    },
    {
      key: 'version',
      label: t('import-export.version', 'Heroic version'),
      value: manifest.heroicVersion
    },
    {
      key: 'platform',
      label: t('import-export.platform', 'Platform'),
      value: (
        <>
          {platformName(manifest.platform)}
          {!platformMatches && (
            <span className="ImportExportWizard__summaryWarning">
              <WarningAmberIcon fontSize="inherit" />
              {t(
                'import-export.different-platform',
                'different from current ({{current}})',
                { current: platformName(currentPlatform) }
              )}
            </span>
          )}
        </>
      )
    },
    {
      key: 'perGame',
      label: t('import-export.per-game', 'Per-game settings'),
      value: manifest.counts.perGameSettings
    },
    {
      key: 'installedGames',
      label: t('import-export.installed-games', 'Installed games'),
      value:
        Object.entries(manifest.counts.installedGames)
          .map(
            ([runner, count]) => `${runnerLabel(runner as Runner, t)}: ${count}`
          )
          .join(', ') || '0'
    },
    {
      key: 'wineVersions',
      label: t('import-export.wine-versions', 'Wine versions'),
      value: manifest.counts.wineVersions
    }
  ]

  if (manifest.stages.includes('categories')) {
    rows.push({
      key: 'categories',
      label: t('import-export.categories', 'Custom categories'),
      value: manifest.counts.categories ?? 0
    })
  }

  if (manifest.stages.includes('playtime')) {
    rows.push({
      key: 'playtime',
      label: t('import-export.stage.playtime', 'Playtime and play history'),
      value: manifest.counts.playtimeGames ?? 0
    })
  }

  return (
    <section>
      <h3 className="ImportExportWizard__heading">
        {t('import-export.step2.title', 'Backup summary')}
      </h3>
      <Table
        columns={[
          {
            key: 'label',
            header: t('import-export.summaryProperty', 'Property'),
            render: (row) => row.label,
            width: '40%'
          },
          {
            key: 'value',
            header: t('import-export.summaryValue', 'Value'),
            render: (row) => row.value,
            align: 'end'
          }
        ]}
        rows={rows}
        rowKey={(row) => row.key}
        density="compact"
        stickyHeader={false}
      />
      {!platformMatches && (
        <div className="ImportExportWizard__warningCard">
          <WarningAmberIcon />
          <div>
            <strong>
              {t(
                'import-export.platform-limitations.title',
                'Importing across platforms has limitations'
              )}
            </strong>
            <ul className="ImportExportWizard__limitationsList">
              <li>
                {t(
                  'import-export.platform-limitations.works',
                  'Store logins, game library, sideloaded entries and custom categories work on any platform.'
                )}
              </li>
              <li>
                {t(
                  'import-export.platform-limitations.wine',
                  'Wine/Proton versions, prefixes and related settings only apply on Linux and macOS — they are skipped on Windows.'
                )}
              </li>
              <li>
                {t(
                  'import-export.platform-limitations.paths',
                  'Install paths from another operating system are usually invalid, so imported games may need to be reinstalled or have their paths fixed in the next steps.'
                )}
              </li>
              <li>
                {t(
                  'import-export.platform-limitations.settings',
                  'Global settings may reference tools and folders that do not exist here — review them before overwriting your current settings.'
                )}
              </li>
            </ul>
          </div>
        </div>
      )}
      {warnings.map((w) => (
        <Alert key={w} variant="warning">
          {w}
        </Alert>
      ))}
      {errors.map((e) => (
        <Alert key={e} variant="error">
          {e}
        </Alert>
      ))}
      {!formatSupported && (
        <Alert variant="error">
          {t(
            'import-export.unsupported-format',
            'This backup uses a newer format than this build of Heroic supports.'
          )}
        </Alert>
      )}
    </section>
  )
}

interface StepGlobalSettingsProps {
  validation: HeroicBackupValidationReport
  includeGlobal: boolean
  setIncludeGlobal: (v: boolean) => void
  overwriteGlobal: boolean
  setOverwriteGlobal: (v: boolean) => void
  includeCategories: boolean
  setIncludeCategories: (v: boolean) => void
  includePlaytime: boolean
  setIncludePlaytime: (v: boolean) => void
}

export function StepGlobalSettings({
  validation,
  includeGlobal,
  setIncludeGlobal,
  overwriteGlobal,
  setOverwriteGlobal,
  includeCategories,
  setIncludeCategories,
  includePlaytime,
  setIncludePlaytime
}: StepGlobalSettingsProps) {
  const { t } = useTranslation()
  const { manifest } = validation
  const hasGlobal = manifest.stages.includes('globalSettings')
  const hasCategories = manifest.stages.includes('categories')
  return (
    <section>
      <h3 className="ImportExportWizard__heading">
        {t('import-export.step3.title', 'Global settings')}
      </h3>
      {!hasGlobal ? (
        <p className="ImportExportWizard__hint">
          {t(
            'import-export.step3.none',
            'This backup does not contain global settings.'
          )}
        </p>
      ) : (
        <>
          <ToggleSwitch
            htmlId="ie-include-global"
            title={t('import-export.step3.toggle', 'Import global settings')}
            value={includeGlobal}
            handleChange={() => setIncludeGlobal(!includeGlobal)}
          />
          {includeGlobal && (
            <ToggleSwitch
              htmlId="ie-overwrite-global"
              title={t(
                'import-export.step3.overwrite',
                'Overwrite current global settings'
              )}
              description={t(
                'import-export.step3.overwriteBody',
                'Off by default. Turn this on to replace your current Heroic settings with the ones in the backup.'
              )}
              value={overwriteGlobal}
              handleChange={() => setOverwriteGlobal(!overwriteGlobal)}
            />
          )}
        </>
      )}
      {hasCategories && (
        <div className="ImportExportWizard__categoriesToggle">
          <ToggleSwitch
            htmlId="ie-include-categories"
            title={t(
              'import-export.step3.categories',
              'Import custom categories ({{count}})',
              { count: manifest.counts.categories ?? 0 }
            )}
            value={includeCategories}
            handleChange={() => setIncludeCategories(!includeCategories)}
          />
          <p className="ImportExportWizard__hint">
            {t(
              'import-export.step3.categoriesHint',
              'Replaces your current custom categories with the ones from the backup.'
            )}
          </p>
        </div>
      )}
      {manifest.stages.includes('playtime') && (
        <div className="ImportExportWizard__categoriesToggle">
          <ToggleSwitch
            htmlId="ie-include-playtime"
            title={t(
              'import-export.step3.playtime',
              'Import playtime and play history ({{count}} games)',
              {
                count: manifest.counts.playtimeGames ?? 0
              }
            )}
            value={includePlaytime}
            handleChange={() => setIncludePlaytime(!includePlaytime)}
          />
          <p className="ImportExportWizard__hint">
            {t(
              'import-export.step3.playtimeHint',
              'Updates local play history with the data in the backup; other games are unchanged.'
            )}
          </p>
        </div>
      )}
    </section>
  )
}

interface StepCredentialsProps {
  validation: HeroicBackupValidationReport
  included: Partial<Record<Runner, boolean>>
  setIncluded: (v: Partial<Record<Runner, boolean>>) => void
}

export function StepCredentials({
  validation,
  included,
  setIncluded
}: StepCredentialsProps) {
  const { t } = useTranslation()
  return (
    <section>
      <h3 className="ImportExportWizard__heading">
        {t('import-export.step5.title', 'Store logins')}
      </h3>
      <p className="ImportExportWizard__hint">
        {t(
          'import-export.step5.hint',
          'Credentials are imported as-is. If a token has expired, you will be asked to log in again next time you open the store.'
        )}
      </p>
      <ul className="ImportExportWizard__credList">
        {validation.credentials.map((cred) => (
          <li key={cred.runner} className="ImportExportWizard__credRow">
            <div className="ImportExportWizard__credLeft">
              <div>
                <div className="ImportExportWizard__credName">
                  {runnerLabel(cred.runner, t)}
                </div>
                {cred.displayName && (
                  <div className="ImportExportWizard__credUser">
                    {cred.displayName}
                  </div>
                )}
              </div>
            </div>
            <StatusPill status={cred.present ? 'info' : 'missing'}>
              {cred.present
                ? t('import-export.step5.found', 'Found in backup')
                : t('import-export.step5.missing', 'Not in backup')}
            </StatusPill>
            <ToggleSwitch
              htmlId={`ie-cred-${cred.runner}`}
              title={t('import-export.step5.include', 'Include')}
              value={cred.present && !!included[cred.runner]}
              disabled={!cred.present}
              handleChange={() => {
                if (!cred.present) return
                setIncluded({
                  ...included,
                  [cred.runner]: !included[cred.runner]
                })
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

interface StepPerGameProps {
  validation: HeroicBackupValidationReport
  includedApps: Set<string>
  toggleApp: (appName: string) => void
  setAllApps: (include: boolean) => void
  appFilter: string
  setAppFilter: (v: string) => void
}

export function StepPerGame({
  validation,
  includedApps,
  toggleApp,
  setAllApps,
  appFilter,
  setAppFilter
}: StepPerGameProps) {
  const { t } = useTranslation()
  const filter = appFilter.trim().toLowerCase()
  const allSelected =
    validation.perGameAppNames.length > 0 &&
    includedApps.size === validation.perGameAppNames.length
  const visible = validation.perGameAppNames.filter((appName) => {
    if (!filter) return true
    const info = validation.gameTitles[appName]
    const title = info?.title ?? appName
    return (
      title.toLowerCase().includes(filter) ||
      appName.toLowerCase().includes(filter)
    )
  })
  return (
    <section>
      <h3 className="ImportExportWizard__heading">
        {t('import-export.step4.title', 'Per-game settings to import')}
      </h3>
      <div className="ImportExportWizard__toolbar">
        <TextInputField
          htmlId="ie-app-filter"
          placeholder={t('import-export.step4.filter', 'Filter games')}
          value={appFilter}
          onChange={setAppFilter}
        />
      </div>
      <div className="ImportExportWizard__listControls">
        <label className="ImportExportWizard__selectAll">
          <Checkbox
            checked={allSelected}
            onChange={() => setAllApps(!allSelected)}
          />
          {t('import-export.step4.selectAllGames', 'Select all games')}
        </label>
        <span className="ImportExportWizard__meta">
          {t(
            'import-export.step4.selected',
            '{{selected}} of {{total}} selected',
            {
              selected: includedApps.size,
              total: validation.perGameAppNames.length
            }
          )}
        </span>
      </div>
      <ul className="ImportExportWizard__appList">
        {visible.map((appName) => {
          const info = validation.gameTitles[appName]
          const title = info?.title ?? appName
          const runner = info?.runner ?? 'sideload'
          return (
            <li key={appName} className="ImportExportWizard__appRow">
              <label>
                <Checkbox
                  checked={includedApps.has(appName)}
                  onChange={() => toggleApp(appName)}
                />
                <span className="ImportExportWizard__appTitle">
                  {title}{' '}
                  <span className="ImportExportWizard__appStore">
                    ({runnerLabel(runner, t)})
                  </span>
                </span>
              </label>
            </li>
          )
        })}
        {visible.length === 0 && (
          <li className="ImportExportWizard__meta">
            {t('import-export.step4.none', 'No games match the filter.')}
          </li>
        )}
      </ul>
    </section>
  )
}

interface StepLibrarySystemProps {
  validation: HeroicBackupValidationReport
  pathChoices: Record<string, PathChoice>
  setPathChoices: (v: Record<string, PathChoice>) => void
  includedWineVersions: Set<string>
  setIncludedWineVersions: (v: Set<string>) => void
  downloadMissingGames: boolean
  setDownloadMissingGames: (v: boolean) => void
}

export function StepLibrarySystem({
  validation,
  pathChoices,
  setPathChoices,
  includedWineVersions,
  setIncludedWineVersions,
  downloadMissingGames,
  setDownloadMissingGames
}: StepLibrarySystemProps) {
  const { t } = useTranslation()
  const updateChoice = (appName: string, patch: Partial<PathChoice>) => {
    setPathChoices({
      ...pathChoices,
      [appName]: {
        ...(pathChoices[appName] ?? {
          installAction: 'ignore',
          prefixAction: 'ignore'
        }),
        ...patch
      }
    })
  }

  const { missingWineVersions, pathIssues } = validation
  const installIssues = pathIssues.filter((i) => i.installPathIssue)
  const prefixIssues = pathIssues.filter((i) => i.prefixPathIssue)

  const selectAllInstall = (include: boolean) => {
    const next = { ...pathChoices }
    for (const issue of installIssues) {
      next[issue.appName] = {
        ...(next[issue.appName] ?? {
          installAction: 'ignore',
          prefixAction: 'ignore'
        }),
        installAction: include ? 'download' : 'ignore'
      }
    }
    setPathChoices(next)
  }

  const toggleWineVersion = (version: string) => {
    const next = new Set(includedWineVersions)
    if (next.has(version)) next.delete(version)
    else next.add(version)
    setIncludedWineVersions(next)
  }

  const selectAllWine = (include: boolean) => {
    if (!include) {
      setIncludedWineVersions(new Set())
      return
    }
    setIncludedWineVersions(
      new Set(
        missingWineVersions
          .filter((v) => v.downloadable)
          .map((v) => v.version ?? v.displayName)
      )
    )
  }

  return (
    <section>
      <h3 className="ImportExportWizard__heading">
        {t('import-export.step6.title', 'Library and system')}
      </h3>

      {missingWineVersions.length > 0 && (
        <details open className="ImportExportWizard__details">
          <summary>
            {t(
              'import-export.step6.wineSummary',
              'Missing Wine / Proton versions ({{count}})',
              { count: missingWineVersions.length }
            )}
            <ChevronRight className="ImportExportWizard__chevron" size={18} />
          </summary>
          <p className="ImportExportWizard__hint">
            {t(
              'import-export.step6.wineHint',
              'These versions were installed on the source system but are missing locally. Pick which ones to download — versions that are no longer available are disabled.'
            )}
          </p>
          <div className="ImportExportWizard__toolbar">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => selectAllWine(true)}
            >
              {t('import-export.step4.selectAll', 'Select all')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => selectAllWine(false)}
            >
              {t('import-export.step4.deselectAll', 'Deselect all')}
            </Button>
          </div>
          <ul className="ImportExportWizard__appList">
            {missingWineVersions.map((v) => {
              const versionKey = v.version ?? v.displayName
              const checked = includedWineVersions.has(versionKey)
              return (
                <li key={v.displayName} className="ImportExportWizard__appRow">
                  <label>
                    <Checkbox
                      checked={checked}
                      disabled={!v.downloadable}
                      onChange={() => toggleWineVersion(versionKey)}
                    />
                    <span className="ImportExportWizard__appTitle">
                      {v.displayName}
                      <StatusPill status={v.downloadable ? 'info' : 'warning'}>
                        {v.downloadable
                          ? t(
                              'import-export.step6.wine-downloadable',
                              'Downloadable'
                            )
                          : t(
                              'import-export.step6.wine-unavailable',
                              'Not available'
                            )}
                      </StatusPill>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </details>
      )}

      {installIssues.length > 0 && (
        <details open className="ImportExportWizard__details">
          <summary>
            {t(
              'import-export.step6.installPathsSummary',
              'Games with missing install paths ({{count}})',
              { count: installIssues.length }
            )}
            <ChevronRight className="ImportExportWizard__chevron" size={18} />
          </summary>
          <p className="ImportExportWizard__hint">
            {t(
              'import-export.step6.installPathsHint',
              'The install folders these games used are not on this system. Re-download the ones you want back; unchecked games stay listed with their original (broken) path.'
            )}
          </p>
          <ToggleSwitch
            htmlId="ie-download-missing"
            title={t(
              'import-export.step6.downloadMissing',
              'Re-download selected missing games after import'
            )}
            value={downloadMissingGames}
            handleChange={() => setDownloadMissingGames(!downloadMissingGames)}
          />
          <div className="ImportExportWizard__toolbar">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => selectAllInstall(true)}
              disabled={!downloadMissingGames}
            >
              {t('import-export.step4.selectAll', 'Select all')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => selectAllInstall(false)}
              disabled={!downloadMissingGames}
            >
              {t('import-export.step4.deselectAll', 'Deselect all')}
            </Button>
          </div>
          <ul className="ImportExportWizard__appList">
            {installIssues.map((issue) => {
              const checked =
                pathChoices[issue.appName]?.installAction === 'download'
              return (
                <li key={issue.appName} className="ImportExportWizard__appRow">
                  <label>
                    <Checkbox
                      checked={checked}
                      disabled={!downloadMissingGames}
                      onChange={() =>
                        updateChoice(issue.appName, {
                          installAction: checked ? 'ignore' : 'download'
                        })
                      }
                    />
                    <span className="ImportExportWizard__appTitle">
                      {issue.title}{' '}
                      <span className="ImportExportWizard__appStore">
                        ({runnerLabel(issue.runner, t)})
                      </span>
                      <span className="ImportExportWizard__appBrokenPath">
                        {issue.installPath}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </details>
      )}

      {prefixIssues.length > 0 && (
        <details open className="ImportExportWizard__details">
          <summary>
            {t(
              'import-export.step6.prefixPathsSummary',
              'Games with missing Wine prefixes ({{count}})',
              { count: prefixIssues.length }
            )}
            <ChevronRight className="ImportExportWizard__chevron" size={18} />
          </summary>
          <p className="ImportExportWizard__hint">
            {t(
              'import-export.step6.prefixPathsHint',
              'Choose what to do with each prefix individually — switching to the default prefix is usually the simplest fix.'
            )}
          </p>
          <ul className="ImportExportWizard__issueList">
            {prefixIssues.map((issue) => (
              <li key={issue.appName} className="ImportExportWizard__issueCard">
                <div className="ImportExportWizard__issueHeader">
                  <div>
                    <strong>{issue.title}</strong>
                    <span className="ImportExportWizard__issueRunner">
                      {runnerLabel(issue.runner, t)}
                    </span>
                  </div>
                  <WarningAmberIcon className="ImportExportWizard__issueWarn" />
                </div>
                <PathActionRow
                  label={t('import-export.step6.prefixPath', 'Wine prefix')}
                  currentPath={issue.prefixPath ?? ''}
                  action={pathChoices[issue.appName]?.prefixAction ?? 'ignore'}
                  override={pathChoices[issue.appName]?.prefixOverride}
                  actions={['browse', 'ignore', 'default-prefix']}
                  onAction={(a, path) =>
                    updateChoice(issue.appName, {
                      prefixAction: a,
                      prefixOverride: path
                    })
                  }
                />
              </li>
            ))}
          </ul>
        </details>
      )}

      {validation.installedOK.length > 0 && (
        <details className="ImportExportWizard__details">
          <summary>
            {t(
              'import-export.step6.installedOKSummary',
              'Games found and ready ({{count}})',
              { count: validation.installedOK.length }
            )}
            <ChevronRight className="ImportExportWizard__chevron" size={18} />
          </summary>
          <p className="ImportExportWizard__hint">
            {t(
              'import-export.step6.installedOKHint',
              'These games were installed on the source system and their folders still exist on this machine — they will be re-registered as-is.'
            )}
          </p>
          <ul className="ImportExportWizard__appList">
            {validation.installedOK.map((game) => (
              <li key={game.appName} className="ImportExportWizard__appRow">
                <div className="ImportExportWizard__okRow">
                  <CheckCircleOutlineIcon
                    className="ImportExportWizard__okIcon"
                    fontSize="small"
                  />
                  <span className="ImportExportWizard__appTitle">
                    {game.title}{' '}
                    <span className="ImportExportWizard__appStore">
                      ({runnerLabel(game.runner, t)})
                    </span>
                    <span className="ImportExportWizard__appBrokenPath">
                      {game.installPath}
                    </span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}

      {missingWineVersions.length === 0 && pathIssues.length === 0 && (
        <Alert variant="success">
          {t(
            'import-export.step6.allGood',
            'All install paths and wine versions are present on this system.'
          )}
        </Alert>
      )}
    </section>
  )
}

interface StepDoneProps {
  applyResult: HeroicApplyResult | null
  applying: boolean
  rollbackHintPath?: string
  onWineBusyChange?: (busy: boolean) => void
}

export function StepDone({
  applyResult,
  applying,
  rollbackHintPath,
  onWineBusyChange
}: StepDoneProps) {
  const { t } = useTranslation()

  const queued = applyResult?.wineVersionsQueuedForDownload ?? []
  const queuedTotal = queued.length

  const [wineProgress, setWineProgress] = useState({
    total: queuedTotal,
    completed: 0
  })

  useEffect(() => {
    if (queuedTotal === 0) return undefined

    let cancelled = false
    let gotEvent = false

    void window.api.getWineImportProgress().then((snap) => {
      if (cancelled || gotEvent) return
      setWineProgress({ total: snap.total, completed: snap.completed })
    })

    const off = window.api.onWineImportProgress((_e, snap) => {
      gotEvent = true
      setWineProgress({ total: snap.total, completed: snap.completed })
    })

    return () => {
      cancelled = true
      off()
    }
  }, [queuedTotal])

  const wineBusy =
    wineProgress.total > 0 && wineProgress.completed < wineProgress.total

  useEffect(() => {
    onWineBusyChange?.(wineBusy)
  }, [wineBusy, onWineBusyChange])

  function restart() {
    void window.api.restartHeroic().catch(() => null)
  }

  if (applying || !applyResult) {
    return (
      <section className="ImportExportWizard__done">
        <h3 className="ImportExportWizard__heading">
          {t('import-export.step7.applying', 'Applying backup...')}
        </h3>
      </section>
    )
  }

  return (
    <section className="ImportExportWizard__done">
      <div
        className={classNames('ImportExportWizard__hero', {
          'is-ok': applyResult.ok,
          'is-error': !applyResult.ok
        })}
      >
        {applyResult.ok ? (
          <CheckCircleOutlineIcon fontSize="large" />
        ) : (
          <WarningAmberIcon fontSize="large" />
        )}
        <h3>
          {applyResult.ok
            ? t('import-export.step7.success', 'Backup applied')
            : t('import-export.step7.failure', 'Some steps could not finish')}
        </h3>
      </div>

      {wineBusy && (
        <div className="ImportExportWizard__wineProgress" role="status">
          <DownloadingIcon className="ImportExportWizard__wineProgressIcon" />
          <div>
            <strong>
              {t(
                'import-export.step7.wine-progress-title',
                'Installing Wine / Proton version ({{current}}/{{total}})',
                {
                  current: wineProgress.completed + 1,
                  total: wineProgress.total
                }
              )}
            </strong>
            <p>
              {t(
                'import-export.step7.wine-progress-body',
                'Please wait — Restart and Close are disabled until all selected versions finish installing.'
              )}
            </p>
          </div>
        </div>
      )}

      <ul className="ImportExportWizard__stageList">
        {applyResult.stages.map((s) => (
          <li key={s.stage}>
            <span className="ImportExportWizard__stageDot" data-ok={s.ok} />
            <div>
              <div>{stageLabels(t)[s.stage]}</div>
              {s.message && (
                <div className="ImportExportWizard__stageMsg">{s.message}</div>
              )}
            </div>
          </li>
        ))}
      </ul>

      {applyResult.errors.map((e) => (
        <Alert key={e} variant="error">
          {e}
        </Alert>
      ))}
      {applyResult.warnings.map((w) => (
        <Alert key={w} variant="warning">
          {w}
        </Alert>
      ))}

      {applyResult.gamesQueuedForDownload.length > 0 && (
        <Alert variant="success">
          {t(
            'import-export.step7.queued',
            '{{count}} game(s) were added to the download queue.',
            { count: applyResult.gamesQueuedForDownload.length }
          )}
        </Alert>
      )}

      {rollbackHintPath && (
        <p className="ImportExportWizard__hint">
          {t(
            'import-export.step7.rollback-hint',
            'A rollback snapshot was saved. You can undo this import later from Settings > Import/Export.'
          )}
        </p>
      )}

      {applyResult.ok && (
        <div className="ImportExportWizard__restartBanner">
          <RestartAltIcon />
          <div>
            <strong>
              {t(
                'import-export.step7.restart-title',
                'Restart Heroic to apply all changes'
              )}
            </strong>
            <p>
              {t(
                'import-export.step7.restart-body',
                'Some settings are cached in memory and only take effect after a restart.'
              )}
            </p>
            <Button variant="primary" onClick={restart} disabled={wineBusy}>
              {t('import-export.step7.restart-btn', 'Restart now')}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
