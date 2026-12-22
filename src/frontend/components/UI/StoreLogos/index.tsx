import { Runner } from 'common/types'
import EpicLogo from 'frontend/assets/epic-logo.svg?react'
import GOGLogo from 'frontend/assets/gog-logo.svg?react'
import SideLoad from 'frontend/assets/heroic-icon.svg?react'
import AmazonLogo from 'frontend/assets/amazon-logo.svg?react'
import ZoomLogo from 'frontend/assets/zoom-logo.svg?react'
import ItchioLogo from 'frontend/assets/itchio-logo.svg?react'
import SteamLogo from 'frontend/assets/steam-logo.svg?react'
import HumbleBundleLogo from 'frontend/assets/humble-bundle-logo.svg?react'

const logos: Partial<Record<Runner, typeof EpicLogo>> = {
  legendary: EpicLogo,
  gog: GOGLogo,
  nile: AmazonLogo,
  zoom: ZoomLogo,
  itchio: ItchioLogo,
  steam: SteamLogo,
  'humble-bundle': HumbleBundleLogo
}

type Props = { runner: Runner; className?: string }

export default function StoreLogos({
  runner,
  className = 'store-icon'
}: Props) {
  const Logo = logos[runner] ?? SideLoad
  return <Logo className={className} />
}
