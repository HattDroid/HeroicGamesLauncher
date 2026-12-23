import { PlatformGlyph } from 'frontend/components/UI/basics'
import type { ReactNode } from 'react'
import type {
  GameInfo,
  InstallPlatform,
  Runner,
  WineInstallation
} from 'common/types'
import { writeConfig } from 'frontend/helpers'
import { configStore } from 'frontend/helpers/electronStores'
import type { AvailablePlatforms } from './index'

/** Of the dialogs for importing a game and for one another app manages */
export interface GameDialogProps {
  backdropClick: () => void
  appName: string
  runner: Runner
  platformToInstall: InstallPlatform
  availablePlatforms: AvailablePlatforms
  winePrefix: string
  crossoverBottle: string
  wineVersion: WineInstallation | undefined
  children: ReactNode
  gameInfo: GameInfo
}

export const getDefaultInstallPath = () =>
  configStore.get_nodefault('settings')?.defaultInstallPath ??
  `${configStore.get('userHome', '')}/Games/Heroic`

export const PlatformIcons = ({
  platforms
}: {
  platforms: AvailablePlatforms
}) => (
  <>
    {platforms.map(({ value }) => (
      <PlatformGlyph
        className="InstallModal__platformIcon"
        platform={value}
        key={value}
      />
    ))}
  </>
)

/** Keeps what was chosen for a game that needs Wine */
export async function saveWineSettings(
  appName: string,
  wine: {
    winePrefix: string
    wineVersion?: WineInstallation
    wineCrossoverBottle: string
  }
) {
  const { wineVersion } = wine
  if (window.platform === 'win32' || !wineVersion) return
  const settings = await window.api.requestGameSettings(appName)
  await writeConfig({
    appName,
    config: { ...settings, ...wine, wineVersion }
  })
}
