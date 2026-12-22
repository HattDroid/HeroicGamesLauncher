import { Reqs, LaunchOption } from 'common/types'

interface CatalogMapping {
  pageSlug: string
  pageType: string
}

export interface Catalog {
  catalogNs: {
    mappings: CatalogMapping[]
  }
}

export interface Product {
  sandbox: {
    configuration: ProductConfig[]
  }
}

interface ProductConfig {
  configs: {
    shortDescription: string
    technicalRequirements: {
      macos: Reqs[] | null
      windows: Reqs[] | null
    }
  }
}

// Types specifically for Legendary/Epic

// Possible platforms for `legendary list --platform`
export type LegendaryInstallPlatform =
  | 'Windows'
  | 'Win32'
  | 'Mac'
  | 'Android'
  | 'iOS'

// Metadata in `~/.config/legendary/installed.json`
export interface InstalledJsonMetadata {
  app_name: string
  base_urls: string[]
  executable: string
  install_path: string
  install_size: number
  install_tags: string[]
  is_dlc: boolean
  platform: LegendaryInstallPlatform
  save_path?: string
  title: string
  version: string
}

// Metadata in `~/.config/legendary/metadata/AppName.json`
export interface GameMetadata {
  app_name: string
  base_urls: string[]
  metadata: GameMetadataInner
}

export interface GameMetadataInner {
  categories: { path: string }[]
  customAttributes?: {
    [key in CustomAttributeType]: CustomAttributeValue | undefined
  }
  description: string
  developer: string
  dlcItemList?: GameMetadataInner[]
  id: string
  mainGameItem?: GameMetadataInner
  shortDescription?: string
  namespace: string
  releaseInfo: ReleaseInfo[]
  status: 'ACTIVE'
  technicalDetails?: string
  title: string
}

type CustomAttributeType =
  | 'AppAccessType'
  | 'CanRunOffline'
  | 'CanSkipKoreanIdVerification'
  | 'CloudIncludeList'
  | 'CloudSaveFolder'
  | 'CloudSaveFolder_MAC'
  | 'FolderName'
  | 'HasGateKeeper'
  | 'LaunchSocialOnFirstInstall'
  | 'MonitorPresence'
  | 'PresenceId'
  | 'RequirementsJson'
  | 'SysTrayRestore'
  | 'UseAccessControl'
  | 'com.epicgames.portal.product.privacyPolicyUrl'
  | 'com.epicgames.portal.product.websiteUrl'
  | 'extraLaunchOption_001_Args'
  | 'extraLaunchOption_001_Name'
  | 'ThirdPartyManagedApp'
  | 'AdditionalCommandLine'
  | 'ThirdPartyManagedProvider'
  | 'GameID'
  | 'RegistryKey'
  | 'RegistryPath'

interface CustomAttributeValue {
  type: 'STRING'
  value: string
}

interface ReleaseInfo {
  appId: string
  id: string
  platform?: LegendaryInstallPlatform[]
}

// Output of `legendary info AppName --json`
export interface LegendaryInstallInfo {
  game: GameInstallInfo
  manifest: GameManifest
}

interface GameInstallInfo {
  app_name: string
  cloud_save_folder?: string
  cloud_save_folder_mac?: string
  cloud_saves_supported: boolean
  external_activation: string
  is_dlc: boolean
  launch_options: Array<LaunchOption>
  owned_dlc: Array<DLCInfo>
  platform_versions: Record<LegendaryInstallPlatform, string>
  title: string
  version: string
}

export interface DLCInfo {
  app_name: string
  title: string
  is_installed?: boolean
}

interface GameManifest {
  app_name: string
  build_id: string
  build_version: string
  disk_size: number
  download_size: number
  install_tags: Array<string>
  prerequisites?: Prerequisite
  size: number
  tag_disk_size: TagInfo[]
  tag_download_size: TagInfo[]
  type: 'binary'
  version: number
}

interface Prerequisite {
  args: string
  ids: string[]
  name: string
  path: string
}

interface TagInfo {
  // The tag this info describes
  tag: string
  // How many files are included in this tag
  count: number
  // How big the tag is (in bytes)
  size: number
}

// types for the Legendary API https://heroic.legendary.gl/v1/version.json
/* export type CxBottle = {
  description: string
  manifest: string
  name: string
  version: number
}

export type GameOverride = {
  sdl_config: Record<string, number>
}

/* export type ReleaseInfoLegendaryAPI = {
  critical: boolean
  downloads: Record<string, string>
  name: string
  summary: string
  version: string
} */

export type ResponseDataLegendaryAPI = {
  game_overrides: GameOverride
  // release_info: ReleaseInfoLegendaryAPI
  runtimes: unknown[]
}

export interface SelectiveDownload {
  tags: Array<string>
  name: string
  description: string
  required?: boolean
}

export interface EpicPlaytimeSession {
  appName: string
  startTime: string
  endTime: string
}

export interface EpicPlaytimeQueueItem {
  session: EpicPlaytimeSession
  accountId?: string
}
