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
    legendary: t(
      'not_logged_in.epic',
      "You are not logged in with an Epic account in Heroic. Don't use the store page to login, click the following button instead:"
    ),
    gog: t(
      'not_logged_in.gog',
      "You are not logged in with a GOG account in Heroic. Don't use the store page to login, click the following button instead:"
    ),
    nile: t(
      'not_logged_in.amazon',
      "You are not logged in with an Amazon account in Heroic. Don't use the store page to login, click the following button instead:"
    ),
    zoom: t(
      'not_logged_in.zoom',
      "You are not logged in with a Zoom account in Heroic. Don't use the store page to login, click the following button instead:"
    ),
    'humble-bundle': t(
      'not_logged_in.humble-bundle',
      "You are not logged in with an Humble bundle account in Heroic. Don't use the store page to login, click the following button instead:"
    )
  }

  return (
    <Modal onClose={onClose} size="sm" className="notLoggedIn" showCloseButton>
      <ModalHeader>
        {t('not_logged_in.title', 'You are NOT logged in')}
      </ModalHeader>
      <ModalContent>
        <p>{texts[runner]}</p>
        <Button
          className="notLoggedIn__loginButton"
          onClick={() => {
            onClose()
            void navigate(`/loginweb/${runner}`)
          }}
        >
          {t('not_logged_in.login', 'Log in')}
        </Button>
      </ModalContent>
    </Modal>
  )
}
