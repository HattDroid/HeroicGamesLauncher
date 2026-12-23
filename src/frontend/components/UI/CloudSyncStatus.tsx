import {
  Cloud,
  CloudAlert,
  CloudCheck,
  CloudOff,
  RefreshCw,
  type LucideIcon,
  ArrowLeft,
  CloudDownload,
  CloudUpload,
  FolderOpen
} from 'lucide-react'
import type {
  SteamCloudSyncState,
  SteamCloudFile,
  SteamCloudSyncDirection,
  SteamCloudSyncStatus
} from 'common/types/steam'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { toIntlLocale } from 'common/utils'
import { formatSize } from 'common/format'
import { useDisplayUnits } from 'frontend/state/DisplayUnits'
import { Alert, type AlertVariant, Badge, Icon, Tooltip } from './basics'
import Button from './Button'
import {
  EmptyState,
  SettingRow,
  SettingsCard,
  Table,
  type TableColumn
} from './layout'
import { getIntlLocale } from 'frontend/helpers'
import type { GameInfo } from 'common/types'
import useGlobalState from 'frontend/state/GlobalStateV2'

/** Icon shown for each sync outcome, in the library and in the modal. */
const CLOUD_SYNC_ICONS: Record<SteamCloudSyncState, LucideIcon> = {
  unknown: Cloud,
  ok: CloudCheck,
  // A plain circling arrow — a spinning cloud reads as odd. Arrows point
  // clockwise to match the spin direction.
  syncing: RefreshCw,
  conflicts: CloudAlert,
  incomplete: CloudAlert,
  failed: CloudOff
}

/** States that warrant the attention dot. */
function issueLevel(
  state: SteamCloudSyncState
): 'none' | 'warning' | 'error' {
  if (state === 'conflicts' || state === 'failed') return 'error'
  if (state === 'incomplete') return 'warning'
  return 'none'
}

/** One human-readable line per state, used as tooltip and modal heading. */
function getStateLabel(t: TFunction, state: SteamCloudSyncState) {
  return {
    unknown: t('cloudSync.state.unknown', 'Steam Cloud saves — not synced yet'),
    ok: t('cloudSync.state.ok', 'Steam Cloud saves are up to date'),
    syncing: t('cloudSync.state.syncing', 'Syncing Steam Cloud saves…'),
    conflicts: t(
      'cloudSync.state.conflicts',
      'Steam Cloud saves conflict with this PC'
    ),
    incomplete: t('cloudSync.state.incomplete', 'Steam Cloud sync incomplete'),
    failed: t('cloudSync.state.failed', 'Steam Cloud sync failed')
  }[state]
}

interface SteamCloudSyncPanelProps {
  appName: string
  status: SteamCloudSyncStatus
}

/** Ascending, so the last match is the largest unit that still fits. */
const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['second', 1000],
  ['minute', 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['day', 24 * 60 * 60 * 1000],
  ['week', 7 * 24 * 60 * 60 * 1000],
  ['month', 30 * 24 * 60 * 60 * 1000],
  ['year', 365 * 24 * 60 * 60 * 1000]
]

function formatRelative(when: number, language: string): string {
  const difference = when - Date.now()
  const magnitude = Math.abs(difference)

  let unit: Intl.RelativeTimeFormatUnit = 'second'
  let unitMs = 1000
  for (const [candidate, candidateMs] of RELATIVE_UNITS) {
    if (magnitude < candidateMs) break
    unit = candidate
    unitMs = candidateMs
  }

  return new Intl.RelativeTimeFormat(toIntlLocale(language), {
    numeric: 'auto'
  }).format(Math.round(difference / unitMs), unit)
}

/** Alert tone and glyph per state. */
const STATE_ALERT: Record<
  SteamCloudSyncState,
  { variant: AlertVariant; glyph: LucideIcon }
> = {
  unknown: { variant: 'neutral', glyph: Cloud },
  ok: { variant: 'success', glyph: CloudCheck },
  syncing: { variant: 'info', glyph: RefreshCw },
  conflicts: { variant: 'error', glyph: CloudAlert },
  incomplete: { variant: 'warning', glyph: CloudAlert },
  failed: { variant: 'error', glyph: CloudOff }
}

interface ActionProps {
  glyph: LucideIcon
  label: string
  /** Second line: the timestamp or size context for this action. */
  hint?: string
  button: string
  primary?: boolean
  disabled?: boolean
  onClick: () => void
}

function CloudSyncAction({
  glyph,
  label,
  hint,
  button,
  primary,
  disabled,
  onClick
}: ActionProps) {
  return (
    <SettingRow label={label} description={hint}>
      <Button
        variant={primary ? 'primary' : 'secondary'}
        size="sm"
        className="cloudSyncActionButton"
        icon={<Icon glyph={glyph} size="sm" />}
        disabled={disabled}
        onClick={onClick}
      >
        {button}
      </Button>
    </SettingRow>
  )
}

/**
 * Steam Cloud status, sync actions and file list, shared by the game-page
 * dialog and the per-game Cloud Saves settings tab.
 */
export function SteamCloudSyncPanel({ appName, status }: SteamCloudSyncPanelProps) {
  const { t, i18n } = useTranslation()
  const units = useDisplayUnits((state) => state.units)

  const [current, setCurrent] = useState(status)
  const [busy, setBusy] = useState(false)
  const [files, setFiles] = useState<SteamCloudFile[] | null>(null)
  const [loadingFiles, setLoadingFiles] = useState(false)
  const [showFiles, setShowFiles] = useState(false)

  // Keep in step with syncs triggered elsewhere.
  useEffect(() => setCurrent(status), [status])

  const loadFiles = useCallback(async () => {
    setLoadingFiles(true)
    try {
      setFiles(await window.api.listSteamCloudFiles(appName))
    } finally {
      setLoadingFiles(false)
    }
  }, [appName])

  // The listing also feeds the timestamps on the buttons, so fetch it up front.
  useEffect(() => {
    void loadFiles()
  }, [loadFiles])

  const runSync = useCallback(
    async (direction: SteamCloudSyncDirection) => {
      setBusy(true)
      try {
        setCurrent(await window.api.runSteamCloudSync(appName, direction))
      } finally {
        setBusy(false)
      }
      await loadFiles()
    },
    [appName, loadFiles]
  )

  const resolve = useCallback(
    async (side: 'cloud' | 'local') => {
      setBusy(true)
      try {
        setCurrent(await window.api.resolveSteamCloudSync(appName, side))
      } finally {
        setBusy(false)
      }
      await loadFiles()
    },
    [appName, loadFiles]
  )

  // Newest first
  const sortedFiles = useMemo(
    () => (files ? [...files].sort((a, b) => b.timestamp - a.timestamp) : null),
    [files]
  )

  const cloudStats = useMemo(() => {
    if (!files?.length) return null
    return {
      count: files.length,
      size: files.reduce((total, file) => total + file.size, 0),
      // Aurelia reports seconds, `Date` wants milliseconds.
      newest: Math.max(...files.map((file) => file.timestamp)) * 1000
    }
  }, [files])

  const language = getIntlLocale(i18n.language)
  const hasIssue =
    current.state === 'conflicts' ||
    current.state === 'failed' ||
    current.state === 'incomplete'

  const lastSyncExact = current.lastSync
    ? new Date(current.lastSync).toLocaleString()
    : undefined
  const lastSyncLabel = current.lastSync
    ? formatRelative(current.lastSync, language)
    : t('cloudSync.never', 'Never')

  const cloudAge = cloudStats
    ? formatRelative(cloudStats.newest, language)
    : undefined
  const stillChecking = loadingFiles && !files

  const checkingHint = t('cloudSync.hint.checking', 'Checking Steam Cloud…')
  const cloudEmptyHint = t(
    'cloudSync.hint.cloudEmpty',
    'Nothing in Steam Cloud yet'
  )

  const cloudCopyHint = cloudAge
    ? t('cloudSync.hint.cloudCopy', 'Cloud copy from {{when}}', {
        when: cloudAge
      })
    : stillChecking
      ? checkingHint
      : cloudEmptyHint

  const replaceCloudHint = cloudAge
    ? t(
        'cloudSync.hint.replaceCloud',
        'Replaces the Cloud copy from {{when}}',
        {
          when: cloudAge
        }
      )
    : stillChecking
      ? checkingHint
      : t('cloudSync.hint.firstUpload', 'Creates the first Cloud copy')

  const discardCloudHint = cloudAge
    ? t(
        'cloudSync.hint.discardCloud',
        'Discards the Cloud copy from {{when}}',
        {
          when: cloudAge
        }
      )
    : stillChecking
      ? checkingHint
      : cloudEmptyHint

  const fileCountHint = cloudStats
    ? t('cloudSync.hint.fileCount', '{{count}} files · {{size}}', {
        count: cloudStats.count,
        size: formatSize(cloudStats.size, units)
      })
    : stillChecking
      ? checkingHint
      : cloudEmptyHint

  const stateAlert = STATE_ALERT[current.state]

  const fileColumns: TableColumn<SteamCloudFile>[] = [
    {
      key: 'name',
      header: t('cloudSync.column.file', 'File'),
      render: (file) => (
        <span className="cloudSyncFileName">{file.filename}</span>
      )
    },
    {
      key: 'size',
      header: t('cloudSync.column.size', 'Size'),
      align: 'end',
      render: (file) => formatSize(file.size, units)
    },
    {
      key: 'modified',
      header: t('cloudSync.column.modified', 'Modified'),
      align: 'end',
      render: (file) => (
        <span title={new Date(file.timestamp * 1000).toLocaleString()}>
          {formatRelative(file.timestamp * 1000, language)}
        </span>
      )
    }
  ]

  return (
    <div className="cloudSyncPanel">
      {showFiles ? (
        <>
          <SettingsCard
            glyph={FolderOpen}
            title={t('cloudSync.section.files', 'Cloud files')}
            meta={fileCountHint}
            actions={
              <Button
                variant="ghost"
                size="sm"
                icon={<Icon glyph={ArrowLeft} size="sm" />}
                onClick={() => setShowFiles(false)}
              >
                {t('cloudSync.back', 'Back')}
              </Button>
            }
          >
            <Table
              className="cloudSyncFileTable"
              density="compact"
              columns={fileColumns}
              rows={sortedFiles ?? []}
              rowKey={(file) => file.filename}
              loading={loadingFiles}
              loadingRows={4}
              empty={
                <EmptyState
                  glyph={Cloud}
                  title={t(
                    'cloudSync.noFiles',
                    'No files in Steam Cloud for this game.'
                  )}
                />
              }
            />
          </SettingsCard>
        </>
      ) : (
        <>
          <Alert
            variant={stateAlert.variant}
            glyph={stateAlert.glyph}
            title={getStateLabel(t, current.state)}
            className={`cloudSyncSummary state-${current.state}`}
          >
            <span title={lastSyncExact}>
              {t('cloudSync.lastSync', 'Last sync: {{when}}', {
                when: lastSyncLabel
              })}
            </span>
            {hasIssue && (
              <span className="cloudSyncIssueText">
                {current.message ??
                  t('cloudSync.genericIssue', 'The last sync had a problem.')}
              </span>
            )}
            {!!(current.conflicts || current.failed || current.skipped) && (
              <span className="cloudSyncCounts">
                {!!current.conflicts && (
                  <Badge variant="error">
                    {t('cloudSync.count.conflicts', '{{count}} conflicting', {
                      count: current.conflicts
                    })}
                  </Badge>
                )}
                {!!current.failed && (
                  <Badge variant="error">
                    {t('cloudSync.count.failed', '{{count}} failed', {
                      count: current.failed
                    })}
                  </Badge>
                )}
                {!!current.skipped && (
                  <Badge variant="warning">
                    {t('cloudSync.count.skipped', '{{count}} skipped', {
                      count: current.skipped
                    })}
                  </Badge>
                )}
              </span>
            )}
          </Alert>

          <SettingsCard
            className="cloudSyncActions"
            glyph={Cloud}
            title={t('cloudSync.section.actions', 'Sync actions')}
          >
            {current.state === 'conflicts' && (
              <>
                <CloudSyncAction
                  primary
                  glyph={CloudDownload}
                  label={t(
                    'cloudSync.keepCloud',
                    'Resolve: keep Steam Cloud saves'
                  )}
                  hint={cloudCopyHint}
                  button={t('cloudSync.button.keep', 'Keep')}
                  disabled={busy}
                  onClick={() => resolve('cloud')}
                />
                <CloudSyncAction
                  primary
                  glyph={CloudUpload}
                  label={t(
                    'cloudSync.keepLocal',
                    "Resolve: keep this PC's saves"
                  )}
                  hint={discardCloudHint}
                  button={t('cloudSync.button.keep', 'Keep')}
                  disabled={busy}
                  onClick={() => resolve('local')}
                />
              </>
            )}

            <CloudSyncAction
              glyph={CloudDownload}
              label={t('cloudSync.pull', 'Download saves from Cloud')}
              hint={cloudCopyHint}
              button={t('cloudSync.button.download', 'Download')}
              disabled={busy}
              onClick={() => runSync('down')}
            />
            <CloudSyncAction
              glyph={CloudUpload}
              label={t('cloudSync.push', 'Upload local saves to Cloud')}
              hint={replaceCloudHint}
              button={t('cloudSync.button.upload', 'Upload')}
              disabled={busy}
              onClick={() => runSync('up')}
            />
            <CloudSyncAction
              glyph={RefreshCw}
              label={t('cloudSync.sync', 'Sync now (both ways)')}
              hint={
                current.lastSync
                  ? t('cloudSync.hint.lastSync', 'Last synced {{when}}', {
                      when: lastSyncLabel
                    })
                  : t(
                      'cloudSync.hint.neverSynced',
                      'Not synced from Zero yet'
                    )
              }
              button={t('cloudSync.button.sync', 'Sync')}
              disabled={busy}
              onClick={() => runSync('both')}
            />
            <CloudSyncAction
              glyph={FolderOpen}
              label={t('cloudSync.viewFiles', 'View Cloud save files')}
              hint={fileCountHint}
              button={t('cloudSync.button.view', 'View')}
              disabled={busy}
              onClick={() => setShowFiles(true)}
            />
          </SettingsCard>

          {busy && (
            <p className="cloudSyncBusy">
              <Icon glyph={RefreshCw} size="sm" className="lucide-spin" />
              {t('cloudSync.syncing', 'Syncing… please wait.')}
            </p>
          )}
        </>
      )}
    </div>
  )
}

interface CloudSyncStatusProps {
  gameInfo: GameInfo
  className?: string
}

/**
 * Steam Cloud sync indicator
 */
export function CloudSyncStatus(props: CloudSyncStatusProps) {
  const { runner, is_installed } = props.gameInfo
  // Every card of the library has one, so do nothing for the other stores
  return runner === 'steam' && is_installed ? <SteamCloudBadge {...props} /> : null
}

function SteamCloudBadge({ gameInfo, className }: CloudSyncStatusProps) {
  const { t } = useTranslation()
  const [status, setStatus] = useState<SteamCloudSyncStatus | null>(null)
  const { openGameSettingsModal } = useGlobalState.keys('openGameSettingsModal')

  const { app_name: appName } = gameInfo

  useEffect(() => {
    let cancelled = false

    void window.api.getSteamCloudSyncStatus(appName).then((result) => {
      if (!cancelled) setStatus(result)
    })

    // Pick up syncs triggered
    const removeListener = window.api.handleSteamCloudSyncStatusChanged(
      (_e, incoming) => {
        if (!cancelled && incoming.appId === appName) {
          setStatus(incoming)
        }
      }
    )
    return () => {
      cancelled = true
      removeListener()
    }
  }, [appName])

  // Open settings on the saves tab
  const openSettings = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault()
      event.stopPropagation()
      openGameSettingsModal(gameInfo, 'saves')
    },
    [openGameSettingsModal, gameInfo]
  )

  if (!status) return null

  const Icon = CLOUD_SYNC_ICONS[status.state]
  const level = issueLevel(status.state)
  const label = getStateLabel(t, status.state)

  return (
    <Tooltip content={label} asChild>
      <button
        type="button"
        className={`cloudSyncStatusButton state-${status.state}${
          className ? ` ${className}` : ''
        }`}
        aria-label={label}
        onClick={openSettings}
      >
        <Icon />
        {level !== 'none' && (
          <span
            className={`cloudSyncStatusDot${
              level === 'warning' ? ' warning' : ''
            }`}
          />
        )}
      </button>
    </Tooltip>
  )
}
