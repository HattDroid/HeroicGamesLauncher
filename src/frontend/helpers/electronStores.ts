import { Get } from 'type-fest'

import {
  ValidStoreName,
  StoreOptions,
  StoreStructure,
  TypeCheckedStore,
  UnknownGuard
} from 'common/types/electron_store'
import { GameInfo } from 'common/types'

class TypeCheckedStoreFrontend<
  Name extends ValidStoreName
> implements TypeCheckedStore<Name> {
  private storeName: ValidStoreName

  constructor(name: Name, options: StoreOptions<StoreStructure[Name]>) {
    this.storeName = name
    // @ts-expect-error This looks like a bug in electron-store's type definitions
    window.api.storeNew(name, options)
  }

  public has(key: string) {
    return window.api.storeHas(this.storeName, key)
  }

  public get<KeyType extends string>(
    key: KeyType,
    defaultValue: NonNullable<UnknownGuard<Get<StoreStructure[Name], KeyType>>>
  ) {
    return window.api.storeGet(
      this.storeName,
      key,
      defaultValue
    ) as NonNullable<UnknownGuard<Get<StoreStructure[Name], KeyType>>>
  }

  public get_nodefault<KeyType extends string>(key: KeyType) {
    return window.api.storeGet(this.storeName, key) as UnknownGuard<
      Get<StoreStructure[Name], KeyType> | undefined
    >
  }

  public set<KeyType extends string>(
    key: KeyType,
    value: UnknownGuard<Get<StoreStructure[Name], KeyType>>
  ) {
    window.api.storeSet(this.storeName, key, value)
  }

  public delete<KeyType extends string>(key: KeyType) {
    window.api.storeDelete(this.storeName, key)
  }

  public clear() {
    throw new Error('Not implemented for TypeCheckedStoreFrontend')
  }
}

/** The games of a store, as written by the backend */
class LibraryStore<KeyType extends string> {
  constructor(private readonly storeName: string) {
    window.api.storeNew(storeName, {
      cwd: 'store_cache',
      name: storeName,
      clearInvalidConfig: true
    })
  }

  public get(key: KeyType, fallback: GameInfo[]) {
    return window.api.storeGet(this.storeName, key, fallback) as GameInfo[]
  }
}

const configStore = new TypeCheckedStoreFrontend('configStore', {
  cwd: 'store'
})

const libraryStore = new LibraryStore<'library'>('legendary_library')

const wineDownloaderInfoStore = new TypeCheckedStoreFrontend(
  'wineDownloaderInfoStore',
  {
    cwd: 'store',
    name: 'wine-downloader-info'
  }
)

const gogLibraryStore = new LibraryStore<'games'>('gog_library')
const gogInstalledGamesStore = new TypeCheckedStoreFrontend(
  'gogInstalledGamesStore',
  {
    cwd: 'gog_store',
    name: 'installed'
  }
)
const gogConfigStore = new TypeCheckedStoreFrontend('gogConfigStore', {
  cwd: 'gog_store'
})

const zoomLibraryStore = new LibraryStore<'games'>('zoom_library')
const zoomInstalledGamesStore = new TypeCheckedStoreFrontend(
  'zoomInstalledGamesStore',
  {
    cwd: 'zoom_store',
    name: 'installed'
  }
)
const zoomConfigStore = new TypeCheckedStoreFrontend('zoomConfigStore', {
  cwd: 'zoom_store'
})
const humbleBundleLibraryStore = new LibraryStore<'games'>(
  'humble_bundle_library'
)
const humbleBundleConfigStore = new TypeCheckedStoreFrontend(
  'humbleConfigStore',
  {
    cwd: 'humble_bundle_store'
  }
)

const steamLibraryStore = new LibraryStore<'games'>('steam_library')
const steamInstalledGamesStore = new TypeCheckedStoreFrontend(
  'steamInstalledGamesStore',
  {
    cwd: 'steam_store',
    name: 'installed'
  }
)
const steamConfigStore = new TypeCheckedStoreFrontend('steamConfigStore', {
  cwd: 'steam_store'
})

const nileLibraryStore = new LibraryStore<'library'>('nile_library')
const nileConfigStore = new TypeCheckedStoreFrontend('nileConfigStore', {
  cwd: 'nile_store'
})

const itchioLibraryStore = new LibraryStore<'library'>('itchio_library')
const itchioConfigStore = new TypeCheckedStoreFrontend('itchioConfigStore', {
  cwd: 'itchio_store'
})

const timestampStore = new TypeCheckedStoreFrontend('timestampStore', {
  cwd: 'store',
  name: 'timestamp'
})

const sideloadLibrary = new TypeCheckedStoreFrontend('sideloadedStore', {
  cwd: 'sideload_apps',
  name: 'library'
})

const downloadManagerStore = new TypeCheckedStoreFrontend('downloadManager', {
  cwd: 'store',
  name: 'download-manager'
})

const gameOverridesStore = new TypeCheckedStoreFrontend('gameOverridesStore', {
  cwd: 'store',
  name: 'game-overrides'
})

export {
  configStore,
  gogLibraryStore,
  gogInstalledGamesStore,
  gogConfigStore,
  libraryStore,
  timestampStore,
  sideloadLibrary,
  wineDownloaderInfoStore,
  downloadManagerStore,
  nileLibraryStore,
  nileConfigStore,
  itchioLibraryStore,
  itchioConfigStore,
  zoomLibraryStore,
  zoomInstalledGamesStore,
  zoomConfigStore,
  steamLibraryStore,
  steamInstalledGamesStore,
  steamConfigStore,
  gameOverridesStore,
  humbleBundleLibraryStore,
  humbleBundleConfigStore
}
