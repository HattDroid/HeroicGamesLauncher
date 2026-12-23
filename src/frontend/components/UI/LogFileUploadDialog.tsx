import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LoaderCircle } from 'lucide-react'

import { Modal, ModalContent, ModalFooter, ModalHeader } from './Modal'
import Button from './Button'
import { Icon } from './basics'
import useGlobalState from 'frontend/state/GlobalStateV2'

type UploadLogFileProps = Exclude<
  ReturnType<typeof useGlobalState.getState>['uploadLogFileProps'],
  false
>

function UploadDialog({ name, logFileArgs }: UploadLogFileProps) {
  const { t } = useTranslation()
  const { setUploadLogFileProps } = useGlobalState.keys('setUploadLogFileProps')

  const [state, setState] = useState<
    'confirm' | 'uploading' | 'failed' | 'done'
  >('confirm')
  const [uploadUrl, setUploadUrl] = useState('')

  const onClose = () => setUploadLogFileProps(false)

  const doUpload = async () => {
    setState('uploading')
    const result = await window.api
      .uploadLogFile(name, logFileArgs)
      .catch(() => false as const)
    if (!result) {
      setState('failed')
      return
    }
    const [url] = result
    setUploadUrl(url)
    setState('done')
    await navigator.clipboard.writeText(url)
  }

  const [title, content, footer] = {
    confirm: () => [
      t('setting.log.upload.confirm.title'),
      t('setting.log.upload.confirm.content', { name }),
      <>
        <Button onClick={doUpload}>{t('box.yes')}</Button>
        <Button variant="secondary" onClick={onClose}>
          {t('box.no')}
        </Button>
      </>
    ],
    uploading: () => [
      t('setting.log.upload.uploading.title'),
      <>
        <Icon glyph={LoaderCircle} size="xl" className="lucide-spin" />
        <br />
        {t('setting.log.upload.uploading.content')}
      </>,
      <></>
    ],
    failed: () => [
      t('setting.log.upload.error.title'),
      <>
        {t('setting.log.upload.error.content')}
        <br />
        <br />
        {t('setting.log.upload.error.manual_upload')}
      </>,
      <>
        <Button variant="secondary" onClick={onClose}>
          {t('box.ok')}
        </Button>
      </>
    ],
    done: () => [
      t('setting.log.upload.done.title'),
      t('setting.log.upload.done.content', { url: uploadUrl }),
      <>
        <Button onClick={onClose}>{t('box.ok')}</Button>
      </>
    ]
  }[state]()

  return (
    <Modal
      onClose={onClose}
      size="sm"
      tone={state === 'failed' ? 'error' : 'default'}
    >
      <ModalHeader>{title}</ModalHeader>
      <ModalContent>{content}</ModalContent>
      <ModalFooter>{footer}</ModalFooter>
    </Modal>
  )
}

export default function LogFileUploadDialog() {
  const { uploadLogFileProps } = useGlobalState.keys('uploadLogFileProps')
  return uploadLogFileProps ? <UploadDialog {...uploadLogFileProps} /> : null
}
