import './index.scss'
import { Modal, ModalContent, ModalHeader } from 'frontend/components/UI/Modal'
import { UpdateComponent } from 'frontend/components/UI'
import { GameInfo, InstallInfo } from 'common/types'
import { LegendaryInstallInfo } from 'common/types/legendary'
import { useTranslation } from 'react-i18next'
import DLCList from 'frontend/components/UI/DLCList'
import GOGModifyInstallModal from './GOG'
import SteamModifyInstallModal from './Steam'

interface ModifyInstallProps {
  gameInfo: GameInfo
  gameInstallInfo: InstallInfo | null
  onClose: () => void
}

export default function ModifyInstallModal({
  gameInfo,
  gameInstallInfo,
  onClose
}: ModifyInstallProps) {
  const { t } = useTranslation()

  return (
    <Modal
      showCloseButton
      size="lg"
      onClose={onClose}
      className={'ModifyInstall__dialog'}
    >
      <ModalHeader>{t('game.modify', 'Modify installation')}</ModalHeader>
      {gameInfo.runner === 'steam' ? (
        // Fetches its own install info
        <SteamModifyInstallModal gameInfo={gameInfo} onClose={onClose} />
      ) : gameInstallInfo ? (
        <>
          {gameInfo.runner === 'gog' && (
            <GOGModifyInstallModal gameInfo={gameInfo} onClose={onClose} />
          )}
          {gameInfo.runner === 'legendary' && (
            <ModalContent>
              <DLCList
                dlcs={(gameInstallInfo as LegendaryInstallInfo)?.game.owned_dlc}
                runner="legendary"
                mainAppInfo={gameInfo}
                onClose={onClose}
              />
            </ModalContent>
          )}
        </>
      ) : (
        <ModalContent>
          <UpdateComponent />
        </ModalContent>
      )}
    </Modal>
  )
}
