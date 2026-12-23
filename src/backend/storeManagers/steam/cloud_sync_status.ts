import { sendFrontendMessage } from 'backend/ipc'
import type {
  SteamCloudSyncState,
  SteamCloudSyncStatus
} from 'common/types/steam'
import { configStore } from './electronStores'
import type { AureliaCloudSyncResponse } from './aurelia_types'

/**
 * Tracks the outcome of the last Steam Cloud sync per game so the library can
 * render a sync-state icon without re-running a sync just to find out.
 *
 * The record is written by every sync path (launch-time sync, user-initiated
 * sync from the UI, and `syncSaves`) and read by the frontend over IPC. Changes
 * are pushed to the renderer so open views update without polling.
 */

function readAll(): Record<string, SteamCloudSyncStatus> {
  return configStore.get('cloudSync', {})
}

/** Syncs of this session, a stored one may have been cut off by an exit */
const syncing = new Set<string>()

export function getCloudSyncStatus(appId: string): SteamCloudSyncStatus {
  const status = readAll()[appId] ?? { appId, state: 'unknown' }
  return status.state === 'syncing' && !syncing.has(appId)
    ? { ...status, state: 'unknown' }
    : status
}

function writeStatus(status: SteamCloudSyncStatus): SteamCloudSyncStatus {
  if (status.state === 'syncing') syncing.add(status.appId)
  else syncing.delete(status.appId)
  const all = readAll()
  all[status.appId] = status
  configStore.set('cloudSync', all)
  sendFrontendMessage('steamCloudSyncStatusChanged', status)
  return status
}

/** Flags a sync as in-flight so the UI can show a spinner. */
export function markCloudSyncing(appId: string): SteamCloudSyncStatus {
  // Keep `lastSync` so the UI can still show when it last succeeded.
  const { lastSync } = getCloudSyncStatus(appId)
  return writeStatus({ appId, state: 'syncing', lastSync })
}

/**
 * Turns an Aurelia sync response into a user-facing summary.
 *
 * A response is only `ok` when nothing conflicted, failed, or was skipped:
 * Aurelia reports partial success rather than throwing, so we must inspect the
 * counts instead of trusting the absence of an error.
 */
function summariseCloudSync(
  result: AureliaCloudSyncResponse | undefined
): Omit<SteamCloudSyncStatus, 'appId'> {
  const {
    conflicts = [],
    failed = [],
    skipped = [],
    skipped_root_tokens: tokens = []
  } = result ?? {}

  const details = [
    conflicts.length &&
      `${conflicts.length} file(s) diverged between the Cloud and this PC: ${conflicts
        .slice(0, 3)
        .map(({ filename }) => filename)
        .join(', ')}`,
    failed.length &&
      `${failed.length} file(s) failed to transfer: ${failed
        .slice(0, 3)
        .map(({ filename, error }) => `${filename} (${error})`)
        .join('; ')}`,
    skipped.length &&
      `${skipped.length} file(s) could not be placed on disk${
        tokens.length ? ` (unmapped root: ${tokens.join(', ')})` : ''
      }`,
    !result && 'No response from Aurelia'
  ].filter(Boolean)

  let state: SteamCloudSyncState = 'ok'
  if (conflicts.length) state = 'conflicts'
  else if (failed.length || !result) state = 'failed'
  else if (skipped.length) state = 'incomplete'

  return {
    state,
    message: details.join('\n') || undefined,
    conflicts: conflicts.length,
    failed: failed.length,
    skipped: skipped.length
  }
}

/** Records the result of a completed sync attempt. */
export function recordCloudSyncResult(
  appId: string,
  result: AureliaCloudSyncResponse | undefined
): SteamCloudSyncStatus {
  return writeStatus({
    appId,
    lastSync: Date.now(),
    ...summariseCloudSync(result)
  })
}

/** Records a sync that threw before producing a result. */
export function recordCloudSyncError(
  appId: string,
  message: string
): SteamCloudSyncStatus {
  const { lastSync } = getCloudSyncStatus(appId)
  return writeStatus({ appId, state: 'failed', lastSync, message })
}
