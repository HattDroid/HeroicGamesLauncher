import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LoaderCircle } from 'lucide-react'

import { Modal, ModalContent, ModalFooter, ModalHeader } from './Modal'
import Button from './Button'
import { Icon } from './basics'
import useGlobalState from 'frontend/state/GlobalStateV2'

export default function LogUploadDialog() {
  const { t } = useTranslation()
  const { uploadLogFileProps, setUploadLogFileProps } = useGlobalState.keys(
    'uploadLogFileProps',
    'setUploadLogFileProps'
  )

  const [state, setState] = useState<
    'confirm' | 'uploading' | 'failed' | 'done'
  >('confirm')
  const [uploadUrl, setUploadUrl] = useState('')

  if (!uploadLogFileProps) return <></>
  const { name, logFileArgs } = uploadLogFileProps

  const onClose = () => {
    setState('confirm')
    setUploadLogFileProps(false)
  }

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
      t('setting.log.upload.confirm.title', 'Upload log file?'),
      t(
        'setting.log.upload.confirm.content',
        'Do you really want to upload "{{name}}"?',
        { name }
      ),
      <>
        <Button onClick={doUpload}>{t('box.yes')}</Button>
        <Button variant="secondary" onClick={onClose}>
          {t('box.no')}
        </Button>
      </>
    ],
    uploading: () => [
      t('setting.log.upload.uploading.title', 'Uploading'),
      <>
        <Icon glyph={LoaderCircle} size="xl" className="lucide-spin" />
        <br />
        {t('setting.log.upload.uploading.content', 'Uploading log file...')}
      </>,
      <></>
    ],
    failed: () => [
      t('setting.log.upload.error.title', 'Upload failed'),
      <>
        {t(
          'setting.log.upload.error.content',
          "Failed to upload log file. Check Zero's general log for details"
        )}
        <br />
        <br />
        {t(
          'setting.log.upload.error.manual_upload',
          'Click the "SHOW LOG FILE IN FOLDER" button and upload the "launch.log" file manually to Discord or any online file sharing service.'
        )}
      </>,
      <>
        <Button variant="secondary" onClick={onClose}>
          {t('box.ok')}
        </Button>
      </>
    ],
    done: () => [
      t('setting.log.upload.done.title', 'Upload complete'),
      t(
        'setting.log.upload.done.content',
        'Uploaded to {{url}} (URL copied to your clipboard)',
        { url: uploadUrl }
      ),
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
      className="log-upload-result"
    >
      <ModalHeader>{title}</ModalHeader>
      <ModalContent>{content}</ModalContent>
      <ModalFooter>{footer}</ModalFooter>
    </Modal>
  )
}
