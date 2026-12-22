import {
  GameInfo,
  InstallPlatform,
  Runner,
  WineInstallation
} from 'common/types'
import { PlatformIcons, saveWineSettings } from '../shared'
import Anticheat from 'frontend/components/UI/Anticheat'
import {
  ModalFooter,
  ModalHeader,
  ModalContent
} from 'frontend/components/UI/Modal'
import Button from 'frontend/components/UI/Button'
import { install } from 'frontend/helpers/library'
import { hasAnticheatInfo } from 'frontend/hooks/hasAnticheatInfo'
import { InstallProgress } from 'frontend/types'
import React from 'react'
import { useTranslation } from 'react-i18next'
import AllowedIcon from 'frontend/assets/rounded_checkmark_icon.svg?react'
import { AvailablePlatforms } from '..'
import './index.css'

interface Props {
  backdropClick: () => void
  appName: string
  runner: Runner
  platformToInstall: InstallPlatform
  availablePlatforms: AvailablePlatforms
  winePrefix: string
  crossoverBottle: string
  wineVersion: WineInstallation | undefined
  children: React.ReactNode
  gameInfo: GameInfo
}

export default function ThirdPartyDialog({
  appName,
  runner,
  backdropClick,
  gameInfo,
  availablePlatforms,
  wineVersion,
  children,
  crossoverBottle,
  winePrefix,
  platformToInstall
}: Props) {
  const { t } = useTranslation('gamepage')
  const anticheatInfo = hasAnticheatInfo(gameInfo)

  const handleInstall = async () => {
    await saveWineSettings(appName, {
      winePrefix,
      wineVersion,
      wineCrossoverBottle: crossoverBottle
    })
    backdropClick()
    return install({
      gameInfo,
      previousProgress: {} as InstallProgress,
      progress: {} as InstallProgress,
      installPath: 'thirdParty',
      isInstalling: false,
      t,
      platformToInstall,
      showDialogModal: () => backdropClick()
    })
  }

  return (
    <>
      <ModalHeader>
        {gameInfo.overrides?.title || gameInfo.title}
        <PlatformIcons platforms={availablePlatforms} />
      </ModalHeader>
      <ModalContent>
        <div className="thirdPartyNotice">
          <div className="noticeIcon">
            <AllowedIcon />
          </div>
          <div className="noticeInfo">
            <h4>
              {t(
                'third-party-managed.header',
                'This game is managed by a third-party application'
              )}
            </h4>
            <p>
              {t(
                'third-party-managed.notice1',
                'This game is managed by a third-party application: "{{application_name}}"',
                {
                  application_name: gameInfo.isEAManaged
                    ? 'EA app'
                    : gameInfo.thirdPartyManagedApp
                }
              )}
            </p>
            <p>
              {t(
                'third-party-managed.notice2',
                'After clicking Install, Heroic will run the application in order to complete the installation process'
              )}
            </p>
          </div>
        </div>
        <Anticheat anticheatInfo={anticheatInfo} />
        {children}
      </ModalContent>
      <ModalFooter>
        <Button onClick={handleInstall} disabled={runner !== 'legendary'}>
          {t('button.install')}
        </Button>
      </ModalFooter>
    </>
  )
}
