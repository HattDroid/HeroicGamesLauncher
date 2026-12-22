import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { WineInstallation } from 'common/types'
import { writeConfig } from 'frontend/helpers'
import { configStore } from 'frontend/helpers/electronStores'
import type { AvailablePlatforms } from './index'

export const getDefaultInstallPath = () =>
  configStore.get_nodefault('settings')?.defaultInstallPath ??
  `${configStore.get('userHome', '')}/Games/Heroic`

export const PlatformIcons = ({
  platforms
}: {
  platforms: AvailablePlatforms
}) => (
  <>
    {platforms.map(({ icon, value }) => (
      <FontAwesomeIcon
        className="InstallModal__platformIcon"
        icon={icon}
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
