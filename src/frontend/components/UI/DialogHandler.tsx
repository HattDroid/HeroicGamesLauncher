import { ReactElement, useEffect, useContext } from 'react'
import {
  Modal,
  ModalContent,
  ModalFooter,
  ModalHeader
} from 'frontend/components/UI/Modal'
import Button from 'frontend/components/UI/Button'
import classNames from 'classnames'
import { useTranslation } from 'react-i18next'
import { DialogType, ButtonOptions } from 'common/types'
import ContextProvider from 'frontend/state/ContextProvider'

interface MessageBoxModalProps {
  title: string
  message: string | ReactElement
  onClose: () => void
  buttons: Array<ButtonOptions>
  buttonLayout?: 'inline' | 'stacked'
  type: DialogType
  className?: string
}

// This function proper parses the message from the backend and returns HTML code with an array of spans and paragraphs
function decodeHTML(html: string): Array<JSX.Element> {
  const txt = document.createElement('textarea')
  txt.innerHTML = html
  return txt.value.split('\n').map((item, key) => {
    return (
      <span key={key}>
        {item}
        <p />
      </span>
    )
  })
}

function MessageBoxModal({
  title,
  message,
  onClose,
  buttons,
  buttonLayout = buttons.length > 2 ? 'stacked' : 'inline',
  type,
  className
}: MessageBoxModalProps) {
  const { t } = useTranslation()
  const isError = type === 'ERROR'

  return (
    <Modal
      onClose={onClose}
      showCloseButton
      tone={isError ? 'error' : 'default'}
      className={classNames({ errorDialog: isError }, className)}
    >
      <ModalHeader>{title}</ModalHeader>
      <ModalContent>
        {isError ? (
          <>
            <div className="errorDialog contentHeader">
              {t('box.error.title')}:
            </div>
            <div className="errorDialog error-box">
              {typeof message === 'string' ? decodeHTML(message) : message}
            </div>
          </>
        ) : (
          message
        )}
      </ModalContent>
      <ModalFooter layout={buttonLayout}>
        {buttons.map((button, i) => (
          <Button
            key={i}
            variant={button.variant ?? (i === 0 ? 'primary' : 'secondary')}
            onClick={() => {
              onClose()
              button.onClick?.()
            }}
          >
            {button.text}
          </Button>
        ))}
      </ModalFooter>
    </Modal>
  )
}

export default function DialogHandler() {
  const { dialogModalOptions, showDialogModal } = useContext(ContextProvider)

  useEffect(
    () =>
      window.api.handleShowDialog((_e, title, message, type, buttons) =>
        showDialogModal({ title, message, type, buttons })
      ),
    []
  )

  if (!dialogModalOptions.showDialog) return null
  const {
    type = 'MESSAGE',
    title = '',
    message = '',
    buttons = [],
    buttonLayout,
    className,
    onClose = () => showDialogModal({ showDialog: false })
  } = dialogModalOptions

  return (
    <MessageBoxModal
      type={type}
      title={title}
      message={message}
      buttons={buttons}
      buttonLayout={buttonLayout}
      className={className}
      onClose={onClose}
    />
  )
}
