import { readdirSync, statSync } from 'graceful-fs'
import { join } from 'path'

import { userHome } from 'backend/constants/paths'
import { logWarning, LogPrefix } from 'backend/logger'
import type {
  BackupDiscoveryResult,
  DiscoveredBackup
} from 'common/types/importExport'

// Zero saves exports as `zero-backup-<timestamp>.zip` in the folder the user
// picked (the home directory by default), and can import those of Heroic. Other
// zips would only clutter the wizard.
const BACKUP_FILE = /^(zero|heroic)-backup-.*\.zip$/i
const MAX_RESULTS = 50

export function discoverBackups(
  directory: string = userHome
): BackupDiscoveryResult {
  try {
    const backups: DiscoveredBackup[] = readdirSync(directory, {
      withFileTypes: true
    })
      .filter((entry) => entry.isFile() && BACKUP_FILE.test(entry.name))
      .flatMap((entry) => {
        const path = join(directory, entry.name)
        try {
          const stats = statSync(path)
          return [
            {
              path,
              fileName: entry.name,
              modifiedAt: stats.mtimeMs,
              size: stats.size
            }
          ]
        } catch {
          return []
        }
      })
      .sort((a, b) => b.modifiedAt - a.modifiedAt)
      .slice(0, MAX_RESULTS)

    return { directory, backups }
  } catch (err) {
    logWarning(
      [`Could not scan ${directory} for Zero backups:`, String(err)],
      LogPrefix.ImportExport
    )
    return { directory, backups: [] }
  }
}
