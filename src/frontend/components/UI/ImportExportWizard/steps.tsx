import type {
  BackupStageId,
  BackupDiscoveryResult,
  BackupValidationReport,
  BackupApplyResult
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
import { formatSize } from 'common/format'
import { useDisplayUnits } from 'frontend/state/DisplayUnits'
import { ToggleSwitch, Checkbox } from 'frontend/components/UI/fields'
import type { Runner } from 'common/types'
import {
  ChevronRight,
  CircleCheck,
  Download,
  File,
  RotateCcw,
  TriangleAlert
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import classNames from 'classnames'

export function stageLabels(
  t: TFunction<'translation'>
): Record<BackupStageId, string> {
  return {
    globalSettings: t('import-export.stage.globalSettings'),
    perGameSettings: t('import-export.stage.perGameSettings'),
    playtime: t('import-export.stage.playtime'),
    credentials: t('import-export.stage.credentials'),
    libraryCache: t('import-export.stage.libraryCache'),
    sideloadLibrary: t('import-export.stage.sideloadLibrary'),
    wineMetadata: t('import-export.stage.wineMetadata'),
    categories: t('import-export.stage.categories')
  }
}

export const ALL_STAGES: BackupStageId[] = [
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

function runnerLabel(runner: Runner, t: TFunction<'translation'>): string {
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
      return t('import-export.sideloaded')
  }
}

function StatusPill({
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

function PathActionRow({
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
    browse: t('import-export.action.browse'),
    ignore: t('import-export.action.ignore'),
    skip: t('import-export.action.skip'),
    download: t('import-export.action.download'),
    'default-prefix': t('import-export.action.defaultPrefix')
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
  const [discovery, setDiscovery] = useState<BackupDiscoveryResult | null>(null)
  const [scanning, setScanning] = useState(true)

  useEffect(() => {
    let cancelled = false
    setScanning(true)
    window.api
      .listBackups()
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
        {t('import-export.step1.title')}
      </h3>
      <p className="ImportExportWizard__hint">
        {t('import-export.step1.hint')}
      </p>

      {!scanning && discovery && (
        <div className="ImportExportWizard__discovered">
          <div className="ImportExportWizard__discoveredHeader">
            <span>
              {t('import-export.step1.found', { folder: discovery.directory })}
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
                    <File size={20} />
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
              {t('import-export.step1.none')}
            </p>
          )}
        </div>
      )}

      <PathSelectionBox
        htmlId="import-file"
        type="file"
        onPathChange={onPick}
        path={filePath}
        placeholder={t('import-export.step1.placeholder')}
        pathDialogTitle={t('import-export.pick-backup')}
        pathDialogFilters={[{ name: 'Zero backup', extensions: ['zip'] }]}
        noDeleteButton
        disabled={validating}
      />
      {validating && (
        <p className="ImportExportWizard__hint">
          {t('import-export.validating')}
        </p>
      )}
      {error && <Alert variant="error">{error}</Alert>}
    </section>
  )
}

interface StepSummaryProps {
  validation: BackupValidationReport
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
      label: t('import-export.created'),
      value: created
    },
    {
      key: 'version',
      label: t('import-export.version'),
      value: manifest.heroicVersion
    },
    {
      key: 'platform',
      label: t('import-export.platform'),
      value: (
        <>
          {platformName(manifest.platform)}
          {!platformMatches && (
            <span className="ImportExportWizard__summaryWarning">
              <TriangleAlert size="1em" />
              {t('import-export.different-platform', {
                current: platformName(currentPlatform)
              })}
            </span>
          )}
        </>
      )
    },
    {
      key: 'perGame',
      label: t('import-export.per-game'),
      value: manifest.counts.perGameSettings
    },
    {
      key: 'installedGames',
      label: t('import-export.installed-games'),
      value:
        Object.entries(manifest.counts.installedGames)
          .map(
            ([runner, count]) => `${runnerLabel(runner as Runner, t)}: ${count}`
          )
          .join(', ') || '0'
    },
    {
      key: 'wineVersions',
      label: t('import-export.wine-versions'),
      value: manifest.counts.wineVersions
    }
  ]

  if (manifest.stages.includes('categories')) {
    rows.push({
      key: 'categories',
      label: t('import-export.categories'),
      value: manifest.counts.categories ?? 0
    })
  }

  if (manifest.stages.includes('playtime')) {
    rows.push({
      key: 'playtime',
      label: t('import-export.stage.playtime'),
      value: manifest.counts.playtimeGames ?? 0
    })
  }

  return (
    <section>
      <h3 className="ImportExportWizard__heading">
        {t('import-export.step2.title')}
      </h3>
      <Table
        columns={[
          {
            key: 'label',
            header: t('import-export.summaryProperty'),
            render: (row) => row.label,
            width: '40%'
          },
          {
            key: 'value',
            header: t('import-export.summaryValue'),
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
          <TriangleAlert />
          <div>
            <strong>{t('import-export.platform-limitations.title')}</strong>
            <ul className="ImportExportWizard__limitationsList">
              <li>{t('import-export.platform-limitations.works')}</li>
              <li>{t('import-export.platform-limitations.wine')}</li>
              <li>{t('import-export.platform-limitations.paths')}</li>
              <li>{t('import-export.platform-limitations.settings')}</li>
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
        <Alert variant="error">{t('import-export.unsupported-format')}</Alert>
      )}
    </section>
  )
}

interface StepGlobalSettingsProps {
  validation: BackupValidationReport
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
        {t('import-export.step3.title')}
      </h3>
      {!hasGlobal ? (
        <p className="ImportExportWizard__hint">
          {t('import-export.step3.none')}
        </p>
      ) : (
        <>
          <ToggleSwitch
            htmlId="ie-include-global"
            title={t('import-export.step3.toggle')}
            value={includeGlobal}
            handleChange={() => setIncludeGlobal(!includeGlobal)}
          />
          {includeGlobal && (
            <ToggleSwitch
              htmlId="ie-overwrite-global"
              title={t('import-export.step3.overwrite')}
              description={t('import-export.step3.overwriteBody')}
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
            title={t('import-export.step3.categories', {
              count: manifest.counts.categories ?? 0
            })}
            value={includeCategories}
            handleChange={() => setIncludeCategories(!includeCategories)}
          />
          <p className="ImportExportWizard__hint">
            {t('import-export.step3.categoriesHint')}
          </p>
        </div>
      )}
      {manifest.stages.includes('playtime') && (
        <div className="ImportExportWizard__categoriesToggle">
          <ToggleSwitch
            htmlId="ie-include-playtime"
            title={t('import-export.step3.playtime', {
              count: manifest.counts.playtimeGames ?? 0
            })}
            value={includePlaytime}
            handleChange={() => setIncludePlaytime(!includePlaytime)}
          />
          <p className="ImportExportWizard__hint">
            {t('import-export.step3.playtimeHint')}
          </p>
        </div>
      )}
    </section>
  )
}

interface StepCredentialsProps {
  validation: BackupValidationReport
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
        {t('import-export.step5.title')}
      </h3>
      <p className="ImportExportWizard__hint">
        {t('import-export.step5.hint')}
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
                ? t('import-export.step5.found')
                : t('import-export.step5.missing')}
            </StatusPill>
            <ToggleSwitch
              htmlId={`ie-cred-${cred.runner}`}
              title={t('import-export.step5.include')}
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
  validation: BackupValidationReport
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
        {t('import-export.step4.title')}
      </h3>
      <div className="ImportExportWizard__toolbar">
        <TextInputField
          htmlId="ie-app-filter"
          placeholder={t('import-export.step4.filter')}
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
          {t('import-export.step4.selectAllGames')}
        </label>
        <span className="ImportExportWizard__meta">
          {t('import-export.step4.selected', {
            selected: includedApps.size,
            total: validation.perGameAppNames.length
          })}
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
                <GameTitle title={title} runner={runner} />
              </label>
            </li>
          )
        })}
        {visible.length === 0 && (
          <li className="ImportExportWizard__meta">
            {t('import-export.step4.none')}
          </li>
        )}
      </ul>
    </section>
  )
}

/** A part of the page which can be folded */
function Section({
  title,
  hint,
  open = true,
  children
}: {
  title: string
  hint: string
  open?: boolean
  children: ReactNode
}) {
  return (
    <details open={open} className="ImportExportWizard__details">
      <summary>
        {title}
        <ChevronRight className="ImportExportWizard__chevron" size={18} />
      </summary>
      <p className="ImportExportWizard__hint">{hint}</p>
      {children}
    </details>
  )
}

function SelectButtons({
  onSelect,
  disabled
}: {
  onSelect: (all: boolean) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="ImportExportWizard__toolbar">
      {[true, false].map((all) => (
        <Button
          key={String(all)}
          variant="secondary"
          size="sm"
          onClick={() => onSelect(all)}
          disabled={disabled}
        >
          {all
            ? t('import-export.step4.selectAll')
            : t('import-export.step4.deselectAll')}
        </Button>
      ))}
    </div>
  )
}

function GameTitle({
  title,
  runner,
  path
}: {
  title: string
  runner: Runner
  path?: string
}) {
  const { t } = useTranslation()
  return (
    <span className="ImportExportWizard__appTitle">
      {title}{' '}
      <span className="ImportExportWizard__appStore">
        ({runnerLabel(runner, t)})
      </span>
      {path !== undefined && (
        <span className="ImportExportWizard__appBrokenPath">{path}</span>
      )}
    </span>
  )
}

const KEEP_PATHS: PathChoice = {
  installAction: 'ignore',
  prefixAction: 'ignore'
}

interface StepLibrarySystemProps {
  validation: BackupValidationReport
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
        ...(pathChoices[appName] ?? KEEP_PATHS),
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
        ...(next[issue.appName] ?? KEEP_PATHS),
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
        {t('import-export.step6.title')}
      </h3>

      {missingWineVersions.length > 0 && (
        <Section
          title={t('import-export.step6.wineSummary', {
            count: missingWineVersions.length
          })}
          hint={t('import-export.step6.wineHint')}
        >
          <SelectButtons onSelect={selectAllWine} />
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
                          ? t('import-export.step6.wine-downloadable')
                          : t('import-export.step6.wine-unavailable')}
                      </StatusPill>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </Section>
      )}

      {installIssues.length > 0 && (
        <Section
          title={t('import-export.step6.installPathsSummary', {
            count: installIssues.length
          })}
          hint={t('import-export.step6.installPathsHint')}
        >
          <ToggleSwitch
            htmlId="ie-download-missing"
            title={t('import-export.step6.downloadMissing')}
            value={downloadMissingGames}
            handleChange={() => setDownloadMissingGames(!downloadMissingGames)}
          />
          <SelectButtons
            onSelect={selectAllInstall}
            disabled={!downloadMissingGames}
          />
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
                    <GameTitle
                      title={issue.title}
                      runner={issue.runner}
                      path={issue.installPath}
                    />
                  </label>
                </li>
              )
            })}
          </ul>
        </Section>
      )}

      {prefixIssues.length > 0 && (
        <Section
          title={t('import-export.step6.prefixPathsSummary', {
            count: prefixIssues.length
          })}
          hint={t('import-export.step6.prefixPathsHint')}
        >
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
                  <TriangleAlert className="ImportExportWizard__issueWarn" />
                </div>
                <PathActionRow
                  label={t('import-export.step6.prefixPath')}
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
        </Section>
      )}

      {validation.installedOK.length > 0 && (
        <Section
          title={t('import-export.step6.installedOKSummary', {
            count: validation.installedOK.length
          })}
          hint={t('import-export.step6.installedOKHint')}
          open={false}
        >
          <ul className="ImportExportWizard__appList">
            {validation.installedOK.map((game) => (
              <li key={game.appName} className="ImportExportWizard__appRow">
                <div className="ImportExportWizard__okRow">
                  <CircleCheck
                    className="ImportExportWizard__okIcon"
                    size={20}
                  />
                  <GameTitle
                    title={game.title}
                    runner={game.runner}
                    path={game.installPath}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {missingWineVersions.length === 0 && pathIssues.length === 0 && (
        <Alert variant="success">{t('import-export.step6.allGood')}</Alert>
      )}
    </section>
  )
}

interface StepDoneProps {
  applyResult: BackupApplyResult | null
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
    void window.api.restartApp().catch(() => null)
  }

  if (applying || !applyResult) {
    return (
      <section className="ImportExportWizard__done">
        <h3 className="ImportExportWizard__heading">
          {t('import-export.step7.applying')}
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
          <CircleCheck size={35} />
        ) : (
          <TriangleAlert size={35} />
        )}
        <h3>
          {applyResult.ok
            ? t('import-export.step7.success')
            : t('import-export.step7.failure')}
        </h3>
      </div>

      {wineBusy && (
        <div className="ImportExportWizard__wineProgress" role="status">
          <Download
            className="ImportExportWizard__wineProgressIcon"
            size="1em"
          />
          <div>
            <strong>
              {t('import-export.step7.wine-progress-title', {
                current: wineProgress.completed + 1,
                total: wineProgress.total
              })}
            </strong>
            <p>{t('import-export.step7.wine-progress-body')}</p>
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
          {t('import-export.step7.queued', {
            count: applyResult.gamesQueuedForDownload.length
          })}
        </Alert>
      )}

      {rollbackHintPath && (
        <p className="ImportExportWizard__hint">
          {t('import-export.step7.rollback-hint')}
        </p>
      )}

      {applyResult.ok && (
        <div className="ImportExportWizard__restartBanner">
          <RotateCcw />
          <div>
            <strong>{t('import-export.step7.restart-title')}</strong>
            <p>{t('import-export.step7.restart-body')}</p>
            <Button variant="primary" onClick={restart} disabled={wineBusy}>
              {t('import-export.step7.restart-btn')}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
