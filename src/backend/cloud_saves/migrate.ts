import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync
} from 'graceful-fs'
import { dirname, join, relative, sep } from 'path'
import type { GameSettings, Runner } from 'common/types'
import type { GOGCloudSavesLocation } from 'common/types/gog'

export const copyMissingSaveFiles = (from: string, to: string): number => {
  if (
    !from ||
    !to ||
    from === to ||
    to.startsWith(from + sep) ||
    from.startsWith(to + sep)
  ) {
    return 0
  }

  try {
    if (!statSync(from).isDirectory()) {
      return 0
    }
  } catch {
    return 0
  }

  let copied = 0
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const source = join(dir, entry.name)
      const destination = join(to, relative(from, source))
      if (entry.isDirectory()) {
        mkdirSync(destination, { recursive: true })
        walk(source)
      } else if (entry.isFile() && !existsSync(destination)) {
        mkdirSync(dirname(destination), { recursive: true })
        copyFileSync(source, destination)
        copied++
      }
    }
  }

  walk(from)
  return copied
}

export const shouldPreserveSavePaths = (
  settings: Pick<GameSettings, 'savePathIsCustom' | 'savesPathFingerprint'>,
  fingerprint: string
): boolean =>
  Boolean(
    settings.savePathIsCustom && settings.savesPathFingerprint !== fingerprint
  )

export const getSavePathMigrations = (
  runner: Runner,
  settings: GameSettings,
  newPaths: string | GOGCloudSavesLocation[]
): Array<[string, string]> => {
  const migrations: Array<[string, string]> = []

  if (runner === 'gog') {
    for (const newLocation of newPaths as GOGCloudSavesLocation[]) {
      const oldLocation = (settings.gogSaves ?? []).find(
        ({ name }) => name === newLocation.name
      )
      if (
        !oldLocation?.location ||
        oldLocation.location === newLocation.location
      ) {
        continue
      }
      migrations.push([oldLocation.location, newLocation.location])
    }
    return migrations
  }

  if (
    typeof newPaths === 'string' &&
    settings.savesPath &&
    settings.savesPath !== newPaths
  ) {
    migrations.push([settings.savesPath, newPaths])
  }

  return migrations
}
