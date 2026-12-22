import { TypeCheckedStoreBackend } from '../../electron_store'
import { join } from 'path'
import { userDataPath } from 'backend/constants/paths'

export const libraryStore = new TypeCheckedStoreBackend('sideloadedStore', {
  cwd: 'sideload_apps',
  name: 'library',
  clearInvalidConfig: true
})

const sideloadStorePath = join(userDataPath, 'sideload_apps')
export const sideloadLibraryPath = join(sideloadStorePath, 'library.json')
