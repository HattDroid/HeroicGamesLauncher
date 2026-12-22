import { join } from 'path'
import { app } from 'electron'
import { TypeCheckedStoreBackend } from 'backend/electron_store'
import CacheStore from 'backend/cache'
import { GameInfo } from 'common/types'
import { ZoomInstallInfo } from 'common/types/zoom'

const zoomStorePath = join(app.getPath('userData'), 'zoom_store')
export const zoomConfigPath = join(zoomStorePath, 'config.json')
export const apiUrl = 'https://www.zoom-platform.com'
export const tokenPath = join(zoomStorePath, '.zoom.token')

const installedGamesStore = new TypeCheckedStoreBackend(
  'zoomInstalledGamesStore',
  {
    cwd: 'zoom_store',
    name: 'installed'
  }
)

const configStore = new TypeCheckedStoreBackend('zoomConfigStore', {
  cwd: 'zoom_store'
})

const libraryStore = new CacheStore<GameInfo[], 'games'>('zoom_library', null)

const installInfoStore = new CacheStore<ZoomInstallInfo>('zoom_install_info')

export { configStore, installedGamesStore, libraryStore, installInfoStore }
