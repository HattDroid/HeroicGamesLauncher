import { existsSync } from 'graceful-fs'
import { addHandler } from 'backend/ipc'
import { importExportRollbackStore } from 'backend/constants/key_value_stores'
import { handleExit } from 'backend/utils'
import { userHome } from 'backend/constants/paths'
import { exportBackup } from './export'
import { discoverBackups } from './discover'
import { validateBackup } from './validate'
import {
  applyBackup,
  getWineImportProgressSnapshot,
  rollbackLastImport
} from './apply'

addHandler('getHomeDir', () => Promise.resolve(userHome))

addHandler('listBackups', () => Promise.resolve(discoverBackups()))

addHandler('getWineImportProgress', () =>
  Promise.resolve(getWineImportProgressSnapshot())
)

addHandler('exportBackup', (_e, options) => exportBackup(options))

addHandler('validateBackup', (_e, sourcePath) =>
  Promise.resolve(validateBackup(sourcePath))
)

addHandler('applyBackup', (_e, options) => applyBackup(options))

addHandler('getRollbackSnapshot', () => {
  const snapshot = importExportRollbackStore.get_nodefault('lastSnapshot')
  if (!snapshot || !existsSync(snapshot.archivePath)) {
    return Promise.resolve(null)
  }
  return Promise.resolve(snapshot)
})

addHandler('rollbackBackup', () => rollbackLastImport())

addHandler('restartApp', async () => handleExit(true))
