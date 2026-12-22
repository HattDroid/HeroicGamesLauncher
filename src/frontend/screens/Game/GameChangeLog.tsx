import { Modal, ModalContent, ModalHeader } from 'frontend/components/UI/Modal'
import { useTranslation } from 'react-i18next'
import { RemoteHtml } from 'frontend/components/UI/RemoteHtml'

interface GameChangeLogProps {
  title: string
  changelog: string
  backdropClick: () => void
}

export default function GameChangeLog({
  title,
  changelog,
  backdropClick
}: GameChangeLogProps) {
  const { t } = useTranslation('gamepage')

  return (
    <Modal showCloseButton onClose={backdropClick}>
      <ModalHeader>
        {t('game.changelogFor', 'Changelog for {{gameTitle}}', {
          gameTitle: title
        })}
      </ModalHeader>
      <ModalContent className="changelogModalContent">
        <RemoteHtml html={changelog} />
      </ModalContent>
    </Modal>
  )
}
