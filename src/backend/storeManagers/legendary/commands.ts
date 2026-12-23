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

export const ValidWinePrefix = Path.refine((potPath) =>
  existsSync(path.join(potPath, 'user.reg'))
).brand('ValidWinePrefix')
export type ValidWinePrefix = z.infer<typeof ValidWinePrefix>

interface AuthCommand {
  subcommand: 'auth'
  '--code'?: NonEmptyString
  '--token'?: NonEmptyString
  '--delete'?: true
}

interface CleanupCommand {
  subcommand: 'cleanup'
}

interface EglSyncCommand {
  subcommand: 'egl-sync'
  '--egl-wine-prefix'?: Path
  '--enable-sync'?: true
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
  '--max-shared-memory'?: PositiveInteger
  '--max-workers'?: PositiveInteger
  '--platform'?: LegendaryPlatform
  '--prefix'?: NonEmptyString
  '--save-path'?: Path
  '--skip-sdl'?: true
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
  '--dry-run'?: true
  '--language'?: NonEmptyString
  '--wrapper'?: NonEmptyString
  '--override-exe'?: Path
  '--origin'?: true
  '--ubisoft'?: true
  '--json'?: true
  '--wine'?: Path
  '--wine-prefix'?: Path
  '--no-wine'?: true
}

interface ListCommand {
  subcommand: 'list'
  '--platform'?: LegendaryPlatform
  '--third-party'?: true
  '--json'?: true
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
  '--accept-path'?: true
}

interface UninstallCommand {
  subcommand: 'uninstall'
  appName: LegendaryAppName
  '--keep-files'?: true
}

interface BaseLegendaryCommand {
  '-v'?: true
  '-y'?: true
  '--version'?: true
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
