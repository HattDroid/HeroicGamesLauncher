import { readdir, access, cp, mkdir } from 'fs/promises'
import { parse, join } from 'path'
import { gamesConfigPath, userHome } from 'backend/constants/paths'
import { GameConfig } from 'backend/game_config'
import { logDebug, logError, logInfo } from 'backend/logger'
import { app } from 'electron'
import { isLinux } from 'backend/constants/environment'
import { portableRoot } from 'backend/constants/portable'
import { legendaryConfigPath } from 'backend/storeManagers/legendary/constants'
import type { PathLike } from 'fs'
import { TypeCheckedStoreBackend } from '../electron_store'
import type { TypeCheckedStore } from 'common/types/electron_store'

class UmuSteamRuntimeMigration implements Migration {
  identifier = 'umu-steam-runtime'
  async run() {
    if (!isLinux) return true

    for (const entry of await readdir(gamesConfigPath, {
      withFileTypes: true
    })) {
      const filename = entry.name
      if (!entry.isFile() || !filename.endsWith('.json')) continue
      const appName = parse(filename).name
      const config = GameConfig.get(appName)
      const settings = (await config.getSettings()) as {
        useSteamRuntime?: boolean
      }
      // NOTE: This will also set the option for non-native games, but the
      //       option is not actually used for them, so it should be fine
      if (settings.useSteamRuntime) {
        config.setSetting('steamRuntime', 'umu-scout')
        logDebug(['Enabled new Steam Runtime option for', appName])
      }
    }
    return true
  }
}

const exists = async (path: PathLike) =>
  access(path).then(
    () => true,
    () => false
  )

class LegendaryGlobalConfigFolderMigration implements Migration {
  identifier = 'legendary-move-global-config-folder'
  async run(): Promise<boolean> {
    // Never pick up accounts of the computer the portable folder is used on
    if (portableRoot) return true

    const hasHeroicSpecificConfig = await exists(legendaryConfigPath)
    // Don't overwrite existing configuration
    if (hasHeroicSpecificConfig) return true

    const globalLegendaryConfig = isLinux
      ? join(app.getPath('appData'), 'legendary')
      : join(userHome, '.config', 'legendary')

    const hasGlobalConfig = await exists(globalLegendaryConfig)
    // Nothing to migrate
    if (!hasGlobalConfig) return true

    await mkdir(legendaryConfigPath, { recursive: true })
    await cp(globalLegendaryConfig, legendaryConfigPath, { recursive: true })
    return true
  }
}

interface Migration {
  identifier: string
  run(): Promise<boolean>
}

export default class MigrationSystem {
  static #instance: MigrationSystem

  constructor() {
    this.migrationsStore = new TypeCheckedStoreBackend('migrationsStore', {
      cwd: 'store',
      name: 'migrations'
    })
  }

  public static get(): MigrationSystem {
    this.#instance ??= new MigrationSystem()
    return this.#instance
  }

  async applyMigrations() {
    const appliedMigrations = this.migrationsStore.get('appliedMigrations', [])

    // NOTE: This intentionally runs migrations sequentially to avoid race conditions
    for (const migration of this.getAllMigrations()) {
      if (appliedMigrations.includes(migration.identifier)) continue

      const wasApplied = await this.applyMigration(migration)
      if (wasApplied) appliedMigrations.push(migration.identifier)
    }

    this.migrationsStore.set('appliedMigrations', appliedMigrations)
  }

  private async applyMigration(migration: Migration): Promise<boolean> {
    logInfo(['Applying migration', `"${migration.identifier}"`])
    const result = await migration.run().catch((e: Error) => e)

    if (!result) {
      // The idea here is that the migration failed, but did so gracefully.
      // It thus (hopefully) printed out some of its own logging on why it
      // failed
      logError([
        'Migration',
        `"${migration.identifier}"`,
        'failed. More details will be available above this message'
      ])
      return false
    }

    if (result instanceof Error) {
      logError([
        'Migration',
        `"${migration.identifier}"`,
        'encountered error while applying:',
        result
      ])
      return false
    }

    logInfo(['Migration', `"${migration.identifier}"`, 'successfully applied'])
    return true
  }

  private getAllMigrations(): Migration[] {
    return [
      new LegendaryGlobalConfigFolderMigration(),
      new UmuSteamRuntimeMigration()
    ]
  }

  private readonly migrationsStore: TypeCheckedStore<'migrationsStore'>
}
