import { ExternalLink } from 'lucide-react'
import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { create } from 'zustand'

import { Modal, ModalContent, ModalHeader } from 'frontend/components/UI/Modal'
import { SvgButton } from 'frontend/components/UI/basics'

import type { UploadedLogData } from 'common/types'
import useGlobalState from 'frontend/state/GlobalStateV2'

const useUploadedLogFiles = create<Record<string, UploadedLogData>>()(
  () => ({})
)

window.api
  .getUploadedLogFiles()
  .then((logFiles) => useUploadedLogFiles.setState(logFiles))

window.api.logFileUploadedSlot((e, url, data) =>
  useUploadedLogFiles.setState({ [url]: data })
)

interface UploadedLogFileItemProps extends UploadedLogData {
  url: string
}
const UploadedLogFileItem = memo(function UploadedLogFileItem(
  props: UploadedLogFileItemProps
) {
  const { url, name, uploadedAt } = props
  const { t } = useTranslation()

  const minutesAgo = Math.round((Date.now() - uploadedAt) / 1000 / 60)
  const uploadedAgoText =
    minutesAgo > 60
      ? t('setting.log.upload.hours-ago', {
          hoursAgo: -Math.round(minutesAgo / 60)
        })
      : t('setting.log.upload.minutes-ago', { minutesAgo: -minutesAgo })

  return (
    <tr>
      <td>{name}</td>
      <td>{uploadedAgoText}</td>
      <td>
        <SvgButton
          onClick={() => window.api.openExternalUrl(url)}
          title={t('setting.log.upload.open')}
        >
          <ExternalLink color="var(--accent)" />
        </SvgButton>
      </td>
    </tr>
  )
})

export default function UploadedLogFilesList() {
  const { showUploadedLogFileList } = useGlobalState.keys(
    'showUploadedLogFileList'
  )
  const uploadedLogFiles = useUploadedLogFiles()
  const { t } = useTranslation()

  const logsSortedByMostRecentlyUploaded = useMemo(() => {
    const logsArr = Object.entries(uploadedLogFiles).map(([url, data]) => ({
      ...data,
      url
    }))
    logsArr.sort((a, b) => b.uploadedAt - a.uploadedAt)
    return logsArr
  }, [uploadedLogFiles])

  if (!showUploadedLogFileList) return <></>

  return (
    <Modal
      onClose={() =>
        useGlobalState.setState({ showUploadedLogFileList: false })
      }
      showCloseButton={true}
    >
      <ModalHeader>{t('setting.log.upload.header')}</ModalHeader>
      <ModalContent>
        {logsSortedByMostRecentlyUploaded.length ? (
          <table className="uploadedLogFilesTable">
            <thead>
              <tr>
                <th>{t('setting.log.upload.title')}</th>
                <th>{t('setting.log.upload.upload-date')}</th>
                <th>{t('setting.log.upload.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {logsSortedByMostRecentlyUploaded.map((logData) => (
                <UploadedLogFileItem key={logData.url} {...logData} />
              ))}
            </tbody>
          </table>
        ) : (
          t('setting.log.upload.no-files')
        )}
      </ModalContent>
    </Modal>
  )
}
