import { z } from 'zod'
import path from 'path'
import { existsSync } from 'graceful-fs'

import { Path } from 'backend/schemas'

export const LegendaryAppName = z.string().brand('LegendaryAppName')
export type LegendaryAppName = z.infer<typeof LegendaryAppName>

export const LegendaryPlatform = z.enum(['Win32', 'Windows', 'Mac'] as const)
export type LegendaryPlatform = z.infer<typeof LegendaryPlatform>

export const NonEmptyString = z.string().min(1).brand('NonEmptyString')
export type NonEmptyString = z.infer<typeof NonEmptyString>

export const PositiveInteger = z
  .number()
  .int()
  .positive()
  .brand('PositiveInteger')
export type PositiveInteger = z.infer<typeof PositiveInteger>

export const URL = z.string().url().brand('URL')
export type URL = z.infer<typeof URL>

// FIXME: This doesn't feel right
export const URI = z.union([Path, URL])
export type URI = z.infer<typeof URI>

export const ValidWinePrefix = Path.refine((potPath) =>
  existsSync(path.join(potPath, 'user.reg'))
).brand('ValidWinePrefix')
export type ValidWinePrefix = z.infer<typeof ValidWinePrefix>

interface AuthCommand {
  subcommand: 'auth'
  '--import'?: true
  '--code'?: NonEmptyString
  '--token'?: NonEmptyString
  '--sid'?: NonEmptyString
  '--delete'?: true
  '--disable-webview'?: true
}

interface CleanupCommand {
  subcommand: 'cleanup'
  '--keep-manifests'?: true
}

interface EglSyncCommand {
  subcommand: 'egl-sync'
  '--egl-manifest-path'?: Path
  '--egl-wine-prefix'?: Path
  '--enable-sync'?: true
  '--disable-sync'?: true
  '--one-shot'?: true
  '--import-only'?: true
  '--export-only'?: true
  '--migrate'?: true
  '--unlink'?: true
}

const EosOverlayAction = z.enum([
  'install',
  'update',
  'remove',
  'enable',
  'disable',
  'info'
] as const)
type EosOverlayAction = z.infer<typeof EosOverlayAction>

interface EosOverlayCommand {
  subcommand: 'eos-overlay'
  action: EosOverlayAction
  '--path'?: Path
  '--prefix'?: ValidWinePrefix
  '--app'?: LegendaryAppName
  '--bottle'?: NonEmptyString
}

interface GetTokenCommand {
  subcommand: 'get-token'
  '--bearer'?: true
  '--json'?: true
}

interface ImportCommand {
  subcommand: 'import'
  appName: LegendaryAppName
  installationDirectory: Path
  '--disable-check'?: true
  '--with-dlcs'?: true
  '--platform'?: LegendaryPlatform
}

interface InfoCommand {
  subcommand: 'info'
  appName: LegendaryAppName
  '--offline'?: true
  '--json'?: true
  '--platform'?: LegendaryPlatform
}

interface InstallCommand {
  subcommand: 'install' | 'download' | 'update' | 'repair'
  appName: LegendaryAppName
  sdlList?: NonEmptyString[]
  '--base-path'?: Path
  '--game-folder'?: NonEmptyString
  '--max-shared-memory'?: PositiveInteger
  '--max-workers'?: PositiveInteger
  '--manifest'?: URI
  '--old-manifest'?: URI
  '--delta-manifest'?: URI
  '--base-url'?: URL
  '--force'?: true
  '--disable-patching'?: true
  '--download-only'?: true
  '--no-install'?: true
  '--update-only'?: true
  '--dlm-debug'?: true
  '--platform'?: LegendaryPlatform
  '--prefix'?: NonEmptyString
  '--exclude'?: NonEmptyString
  '--enable-reordering'?: true
  '--dl-timeout'?: PositiveInteger
  '--save-path'?: Path
  '--repair'?: true
  '--repair-and-update'?: true
  '--ignore-free-space'?: true
  '--disable-delta-manifests'?: true
  '--reset-sdl'?: true
  '--skip-sdl'?: true
  '--disable-sdl'?: true
  '--preferred-cdn'?: NonEmptyString
  '--no-https'?: true
  '--with-dlcs'?: true
  '--skip-dlcs'?: true
}

export interface LaunchCommand {
  subcommand: 'launch'
  appName: LegendaryAppName
  extraArguments?: string
  '--offline'?: true
  '--skip-version-check'?: true
  '--override-username'?: NonEmptyString
  '--dry-run'?: true
  '--language'?: NonEmptyString
  '--wrapper'?: NonEmptyString
  '--set-defaults'?: true
  '--reset-defaults'?: true
  '--override-exe'?: Path
  '--origin'?: true
  '--ubisoft'?: true
  '--json'?: true
  '--wine'?: Path
  '--wine-prefix'?: Path
  '--no-wine'?: true
  '--crossover'?: true
  '--crossover-app'?: Path
  '--crossover-bottle'?: NonEmptyString
}

interface ListCommand {
  subcommand: 'list'
  '--platform'?: LegendaryPlatform
  '--include-ue'?: true
  '-T'?: true
  '--third-party'?: true
  '--include-non-installable'?: true
  '--csv'?: true
  '--tsv'?: true
  '--json'?: true
  '--force-refresh'?: true
}

interface MoveCommand {
  subcommand: 'move'
  appName: LegendaryAppName
  newBasePath: Path
  '--skip-move'?: true
}

interface StatusCommand {
  subcommand: 'status'
  '--offline'?: true
  '--json'?: true
}

interface SyncSavesCommand {
  subcommand: 'sync-saves'
  appName: LegendaryAppName
  '--skip-upload'?: true
  '--skip-download'?: true
  '--force-upload'?: true
  '--force-download'?: true
  '--save-path'?: Path
  '--disable-filters'?: true
  '--accept-path'?: true
}

interface UninstallCommand {
  subcommand: 'uninstall'
  appName: LegendaryAppName
  '--keep-files'?: true
}

interface BaseLegendaryCommand {
  '-v'?: true
  '--debug'?: true
  '-y'?: true
  '--yes'?: true
  '-V'?: true
  '--version'?: true
  '-J'?: true
  '--pretty-json'?: true
}

export type LegendaryCommand = BaseLegendaryCommand &
  (
    | { subcommand: undefined }
    | InstallCommand
    | LaunchCommand
    | ListCommand
    | InfoCommand
    | MoveCommand
    | SyncSavesCommand
    | StatusCommand
    | EosOverlayCommand
    | UninstallCommand
    | ImportCommand
    | CleanupCommand
    | AuthCommand
    | EglSyncCommand
    | GetTokenCommand
  )
