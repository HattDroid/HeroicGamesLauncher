import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal, ModalContent, ModalHeader } from './Modal'
import { Link } from './basics'
import { RemoteHtml } from './RemoteHtml'
import { Release } from 'common/types'

type Props = {
  onClose: () => void
}

export function ChangelogModal({ onClose }: Props) {
  const { t } = useTranslation()
  const [release, setRelease] = useState<Release | null>(null)

  useEffect(() => {
    void window.api.getCurrentChangelog().then(setRelease)
  }, [])

  if (!release) {
    return <></>
  }

  return (
    <div className="changelogModal">
      <Modal onClose={onClose} showCloseButton={true}>
        <ModalHeader>{release.name}</ModalHeader>
        <ModalContent>
          <RemoteHtml
            html={release.body_html ?? ''}
            className="changelogModalContent"
          />
          {release.html_url && (
            <Link
              className="changelogModalFullLink"
              href={release.html_url}
              external
            >
              {t('changelog.view_full', 'View full changelog on GitHub')}
            </Link>
          )}
        </ModalContent>
      </Modal>
    </div>
  )
}
