import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import Button from 'frontend/components/UI/Button'
import { Modal, ModalContent, ModalHeader } from 'frontend/components/UI/Modal'

export type WarnRunner = 'legendary' | 'gog' | 'nile' | 'zoom' | 'humble-bundle'

export default function LoginWarning({
  runner,
  onClose
}: {
  runner: WarnRunner
  onClose: () => void
}) {
  const { t } = useTranslation('gamepage')
  const navigate = useNavigate()

  const texts: Record<WarnRunner, string> = {
    legendary: t('not_logged_in.epic'),
    gog: t('not_logged_in.gog'),
    nile: t('not_logged_in.amazon'),
    zoom: t('not_logged_in.zoom'),
    'humble-bundle': t('not_logged_in.humble-bundle')
  }

  return (
    <Modal onClose={onClose} size="sm" className="notLoggedIn" showCloseButton>
      <ModalHeader>{t('not_logged_in.title')}</ModalHeader>
      <ModalContent>
        <p>{texts[runner]}</p>
        <Button
          className="notLoggedIn__loginButton"
          onClick={() => {
            onClose()
            void navigate(`/loginweb/${runner}`)
          }}
        >
          {t('not_logged_in.login')}
        </Button>
      </ModalContent>
    </Modal>
  )
}
