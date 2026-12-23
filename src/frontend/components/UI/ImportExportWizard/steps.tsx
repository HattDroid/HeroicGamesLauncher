import type {
  BackupStageId,
  BackupDiscoveryResult,
  BackupValidationReport,
  BackupApplyResult
} from 'common/types/importExport'
import type { TFunction } from 'i18next'
import {
  Alert,
  Badge,
  Button,
  PathSelectionBox,
  Table,
  TextInputField
} from 'frontend/components/UI'
import { useEffect, useState, type ReactNode } from 'react'
import { formatSize } from 'common/format'
import { useDisplayUnits } from 'frontend/state/DisplayUnits'
import { ToggleSwitch, Checkbox } from 'frontend/components/UI/fields'
import { getStoreName } from 'frontend/helpers'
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

/** What to import, as chosen in the steps */
export interface ImportChoices {
  globalSettings: boolean
  overwriteGlobal: boolean
  categories: boolean
  playtime: boolean
  apps: Set<string>
  credentials: Partial<Record<Runner, boolean>>
  /** New prefix folders by game. An empty one is the default prefix */
  prefixes: Record<string, string>
  downloadMissing: boolean
  downloads: Set<string>
  wineVersions: Set<string>
}

interface StepProps {
  validation: BackupValidationReport
  choices: ImportChoices
  update: (change: Partial<ImportChoices>) => void
}

function toggled(set: Set<string>, value: string) {
  const next = new Set(set)
  if (!next.delete(value)) next.add(value)
  return next
}

/** A line of a list which can be ticked */
function CheckRow({
  checked,
  disabled,
  onChange,
  children
}: {
  checked: boolean
  disabled?: boolean
  onChange: () => void
  children: ReactNode
}) {
  return (
    <li className="ImportExportWizard__appRow">
      <label>
        <Checkbox checked={checked} disabled={disabled} onChange={onChange} />
        {children}
      </label>
    </li>
  )
}

interface StepPickFileProps {
  filePath: string
  onPick: (path: string) => void
  validating: boolean
  error?: string
}

export function StepPickFile({
  filePath,
  onPick,
  validating,
  error
}: StepPickFileProps) {
  const { t } = useTranslation()
  const units = useDisplayUnits((state) => state.units)
  const [discovery, setDiscovery] = useState<BackupDiscoveryResult>()

  useEffect(() => {
    window.api
      .listBackups()
      .then(setDiscovery)
      .catch(() => null)
  }, [])

  return (
    <section>
      <h3 className="ImportExportWizard__heading">
        {t('import-export.step1.title')}
      </h3>
      <p className="ImportExportWizard__hint">
        {t('import-export.step1.hint')}
      </p>

      {discovery && (
        <div className="ImportExportWizard__discovered">
          <div className="ImportExportWizard__discoveredHeader">
            {t('import-export.step1.found', { folder: discovery.directory })}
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

function platformName(platform: string): string {
  if (platform === 'darwin') return 'macOS'
  if (platform === 'win32') return 'Windows'
  return 'Linux'
}

export function StepSummary({
  validation,
  currentPlatform
}: Pick<StepProps, 'validation'> & { currentPlatform: string }) {
  const { t } = useTranslation()
  const { manifest, platformMatches, warnings } = validation
  const { counts, stages } = manifest

  const rows: [label: string, value: ReactNode][] = [
    [t('import-export.created'), new Date(manifest.createdAt).toLocaleString()],
    [t('import-export.version'), manifest.heroicVersion],
    [
      t('import-export.platform'),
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
    ],
    [t('import-export.per-game'), counts.perGameSettings],
    [
      t('import-export.installed-games'),
      Object.entries(counts.installedGames)
        .map(([runner, count]) => `${getStoreName(runner as Runner)}: ${count}`)
        .join(', ') || '0'
    ],
    [t('import-export.wine-versions'), counts.wineVersions]
  ]
  if (stages.includes('categories')) {
    rows.push([t('import-export.categories'), counts.categories ?? 0])
  }
  if (stages.includes('playtime')) {
    rows.push([t('import-export.stage.playtime'), counts.playtimeGames ?? 0])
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
            render: ([label]) => label,
            width: '40%'
          },
          {
            key: 'value',
            header: t('import-export.summaryValue'),
            render: ([, value]) => value,
            align: 'end'
          }
        ]}
        rows={rows}
        rowKey={([label]) => label}
        density="compact"
        stickyHeader={false}
      />
      {!platformMatches && (
        <Alert
          variant="warning"
          title={t('import-export.platform-limitations.title')}
        >
          <ul className="ImportExportWizard__limitationsList">
            <li>{t('import-export.platform-limitations.works')}</li>
            <li>{t('import-export.platform-limitations.wine')}</li>
            <li>{t('import-export.platform-limitations.paths')}</li>
            <li>{t('import-export.platform-limitations.settings')}</li>
          </ul>
        </Alert>
      )}
      <Alerts variant="warning" texts={warnings} />
    </section>
  )
}

function Alerts({
  variant,
  texts
}: {
  variant: 'warning' | 'error'
  texts: string[]
}) {
  return (
    <>
      {texts.map((text) => (
        <Alert key={text} variant={variant}>
          {text}
        </Alert>
      ))}
    </>
  )
}

export function StepGlobalSettings({ validation, choices, update }: StepProps) {
  const { t } = useTranslation()
  const { counts, stages } = validation.manifest
  return (
    <section>
      <h3 className="ImportExportWizard__heading">
        {t('import-export.step3.title')}
      </h3>
      {!stages.includes('globalSettings') ? (
        <p className="ImportExportWizard__hint">
          {t('import-export.step3.none')}
        </p>
      ) : (
        <>
          <ToggleSwitch
            htmlId="ie-include-global"
            title={t('import-export.step3.toggle')}
            value={choices.globalSettings}
            handleChange={() =>
              update({ globalSettings: !choices.globalSettings })
            }
          />
          {choices.globalSettings && (
            <ToggleSwitch
              htmlId="ie-overwrite-global"
              title={t('import-export.step3.overwrite')}
              description={t('import-export.step3.overwriteBody')}
              value={choices.overwriteGlobal}
              handleChange={() =>
                update({ overwriteGlobal: !choices.overwriteGlobal })
              }
            />
          )}
        </>
      )}
      {stages.includes('categories') && (
        <ToggleSwitch
          htmlId="ie-include-categories"
          title={t('import-export.step3.categories', {
            count: counts.categories ?? 0
          })}
          description={t('import-export.step3.categoriesHint')}
          value={choices.categories}
          handleChange={() => update({ categories: !choices.categories })}
        />
      )}
      {stages.includes('playtime') && (
        <ToggleSwitch
          htmlId="ie-include-playtime"
          title={t('import-export.step3.playtime', {
            count: counts.playtimeGames ?? 0
          })}
          description={t('import-export.step3.playtimeHint')}
          value={choices.playtime}
          handleChange={() => update({ playtime: !choices.playtime })}
        />
      )}
    </section>
  )
}

export function StepCredentials({ validation, choices, update }: StepProps) {
  const { t } = useTranslation()
  const { credentials } = choices
  return (
    <section>
      <h3 className="ImportExportWizard__heading">
        {t('import-export.step5.title')}
      </h3>
      <p className="ImportExportWizard__hint">
        {t('import-export.step5.hint')}
      </p>
      <ul className="ImportExportWizard__credList">
        {validation.credentials.map(({ runner, present, displayName }) => (
          <li key={runner} className="ImportExportWizard__credRow">
            <div>
              <strong>{getStoreName(runner)}</strong>
              {displayName && (
                <div className="ImportExportWizard__credUser">
                  {displayName}
                </div>
              )}
            </div>
            <Badge variant={present ? 'accent' : 'error'}>
              {present
                ? t('import-export.step5.found')
                : t('import-export.step5.missing')}
            </Badge>
            <ToggleSwitch
              htmlId={`ie-cred-${runner}`}
              title={t('import-export.step5.include')}
              value={!!credentials[runner]}
              disabled={!present}
              handleChange={() =>
                update({
                  credentials: {
                    ...credentials,
                    [runner]: !credentials[runner]
                  }
                })
              }
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

export function StepPerGame({ validation, choices, update }: StepProps) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState('')
  const { perGameAppNames, gameTitles } = validation
  const { apps } = choices
  const allSelected =
    perGameAppNames.length > 0 && apps.size === perGameAppNames.length
  const text = filter.trim().toLowerCase()
  const visible = perGameAppNames
    .map((appName) => ({
      appName,
      ...(gameTitles[appName] ?? { title: appName, runner: 'sideload' })
    }))
    .filter(({ appName, title }) =>
      [appName, title].some((name) => name.toLowerCase().includes(text))
    )
  return (
    <section>
      <h3 className="ImportExportWizard__heading">
        {t('import-export.step4.title')}
      </h3>
      <TextInputField
        htmlId="ie-app-filter"
        placeholder={t('import-export.step4.filter')}
        value={filter}
        onChange={setFilter}
      />
      <div className="ImportExportWizard__listControls">
        <label className="ImportExportWizard__selectAll">
          <Checkbox
            checked={allSelected}
            onChange={() =>
              update({ apps: new Set(allSelected ? [] : perGameAppNames) })
            }
          />
          {t('import-export.step4.selectAllGames')}
        </label>
        <span className="ImportExportWizard__meta">
          {t('import-export.step4.selected', {
            selected: apps.size,
            total: perGameAppNames.length
          })}
        </span>
      </div>
      <ul className="ImportExportWizard__appList">
        {visible.map(({ appName, title, runner }) => (
          <CheckRow
            key={appName}
            checked={apps.has(appName)}
            onChange={() => update({ apps: toggled(apps, appName) })}
          >
            <GameTitle title={title} runner={runner} />
          </CheckRow>
        ))}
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
  return (
    <span className="ImportExportWizard__appTitle">
      {title}{' '}
      <span className="ImportExportWizard__appStore">
        ({getStoreName(runner)})
      </span>
      {path !== undefined && (
        <span className="ImportExportWizard__appBrokenPath">{path}</span>
      )}
    </span>
  )
}

export function StepLibrarySystem({ validation, choices, update }: StepProps) {
  const { t } = useTranslation()
  const { missingWineVersions, pathIssues, installedOK } = validation
  const { downloadMissing, downloads, wineVersions, prefixes } = choices
  const installIssues = pathIssues.filter((issue) => issue.installBroken)
  const prefixIssues = pathIssues.filter((issue) => issue.prefixBroken)

  function setPrefix(appName: string, prefix?: string) {
    const next = { ...prefixes }
    delete next[appName]
    if (prefix !== undefined) next[appName] = prefix
    update({ prefixes: next })
  }

  async function pickPrefix(appName: string) {
    const picked = await window.api.openDialog({
      properties: ['openDirectory'],
      title: t('import-export.step6.prefixPath')
    })
    if (typeof picked === 'string') setPrefix(appName, picked)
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
          <SelectButtons
            onSelect={(all) =>
              update({
                wineVersions: all ? downloadableVersions(validation) : new Set()
              })
            }
          />
          <ul className="ImportExportWizard__appList">
            {missingWineVersions.map(({ version, downloadable }) => (
              <CheckRow
                key={version}
                checked={wineVersions.has(version)}
                disabled={!downloadable}
                onChange={() =>
                  update({ wineVersions: toggled(wineVersions, version) })
                }
              >
                <span className="ImportExportWizard__appTitle">
                  {version}
                  <Badge variant={downloadable ? 'accent' : 'warning'}>
                    {downloadable
                      ? t('import-export.step6.wine-downloadable')
                      : t('import-export.step6.wine-unavailable')}
                  </Badge>
                </span>
              </CheckRow>
            ))}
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
            value={downloadMissing}
            handleChange={() => update({ downloadMissing: !downloadMissing })}
          />
          <SelectButtons
            onSelect={(all) =>
              update({
                downloads: new Set(
                  all ? installIssues.map(({ appName }) => appName) : []
                )
              })
            }
            disabled={!downloadMissing}
          />
          <ul className="ImportExportWizard__appList">
            {installIssues.map(({ appName, title, runner, installPath }) => (
              <CheckRow
                key={appName}
                checked={downloads.has(appName)}
                disabled={!downloadMissing}
                onChange={() =>
                  update({ downloads: toggled(downloads, appName) })
                }
              >
                <GameTitle title={title} runner={runner} path={installPath} />
              </CheckRow>
            ))}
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
          <ul className="ImportExportWizard__appList">
            {prefixIssues.map(({ appName, title, runner, prefixPath }) => {
              const prefix = prefixes[appName]
              const actions = [
                [
                  !!prefix,
                  t('import-export.action.browse'),
                  () => void pickPrefix(appName)
                ],
                [
                  prefix === undefined,
                  t('import-export.action.ignore'),
                  () => setPrefix(appName)
                ],
                [
                  prefix === '',
                  t('import-export.action.defaultPrefix'),
                  () => setPrefix(appName, '')
                ]
              ] as const
              return (
                <li key={appName} className="ImportExportWizard__issueCard">
                  <GameTitle
                    title={title}
                    runner={runner}
                    path={prefix || prefixPath}
                  />
                  <div className="ImportExportWizard__toolbar">
                    {actions.map(([active, label, onClick]) => (
                      <Button
                        key={label}
                        variant={active ? 'primary' : 'secondary'}
                        size="sm"
                        onClick={onClick}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </li>
              )
            })}
          </ul>
        </Section>
      )}

      {installedOK.length > 0 && (
        <Section
          title={t('import-export.step6.installedOKSummary', {
            count: installedOK.length
          })}
          hint={t('import-export.step6.installedOKHint')}
          open={false}
        >
          <ul className="ImportExportWizard__appList">
            {installedOK.map(({ appName, title, runner, installPath }) => (
              <li key={appName} className="ImportExportWizard__okRow">
                <CircleCheck className="ImportExportWizard__okIcon" size={20} />
                <GameTitle title={title} runner={runner} path={installPath} />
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

export const downloadableVersions = (validation: BackupValidationReport) =>
  new Set(
    validation.missingWineVersions
      .filter(({ downloadable }) => downloadable)
      .map(({ version }) => version)
  )

export interface WineProgress {
  total: number
  completed: number
}

interface StepDoneProps {
  result: BackupApplyResult
  /** Only while versions of Wine or Proton are installed */
  wineProgress?: WineProgress
}

export function StepDone({ result, wineProgress }: StepDoneProps) {
  const { t } = useTranslation()
  return (
    <section>
      <Alert variant={result.ok ? 'success' : 'error'}>
        <strong>
          {result.ok
            ? t('import-export.step7.success')
            : t('import-export.step7.failure')}
        </strong>
      </Alert>

      {wineProgress && (
        <Alert
          variant="warning"
          glyph={Download}
          title={t('import-export.step7.wine-progress-title', {
            current: wineProgress.completed + 1,
            total: wineProgress.total
          })}
        >
          {t('import-export.step7.wine-progress-body')}
        </Alert>
      )}

      <ul className="ImportExportWizard__stageList">
        {result.stages.map((stage) => (
          <li key={stage.stage}>
            <span className="ImportExportWizard__stageDot" data-ok={stage.ok} />
            <div>
              {stageLabels(t)[stage.stage]}
              {stage.message && (
                <div className="ImportExportWizard__stageMsg">
                  {stage.message}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      <Alerts variant="error" texts={result.errors} />
      <Alerts variant="warning" texts={result.warnings} />

      {result.gamesQueuedForDownload.length > 0 && (
        <Alert variant="success">
          {t('import-export.step7.queued', {
            count: result.gamesQueuedForDownload.length
          })}
        </Alert>
      )}

      {result.rollbackPath && (
        <p className="ImportExportWizard__hint">
          {t('import-export.step7.rollback-hint')}
        </p>
      )}

      {result.ok && (
        <Alert
          variant="info"
          glyph={RotateCcw}
          title={t('import-export.step7.restart-title')}
          actions={
            <Button
              variant="primary"
              size="sm"
              onClick={() => void window.api.restartApp().catch(() => null)}
              disabled={!!wineProgress}
            >
              {t('import-export.step7.restart-btn')}
            </Button>
          }
        >
          {t('import-export.step7.restart-body')}
        </Alert>
      )}
    </section>
  )
}
