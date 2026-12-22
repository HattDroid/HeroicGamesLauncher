import './index.css'

import { UIEvent, useEffect, useRef, useState } from 'react'
import { lineTone } from '../LogPanel'
import { Modal, ModalContent, ModalHeader } from 'frontend/components/UI/Modal'
import { LinearProgress } from '@mui/material'
import classNames from 'classnames'
import { useTranslation } from 'react-i18next'

export function ProgressDialog(props: {
  title: string
  progress: string[]
  showCloseButton: boolean
  onClose: () => void
  children?: JSX.Element
  className?: string
  hideProgress?: boolean
}) {
  const { t } = useTranslation()
  const logRef = useRef<HTMLDivElement>(null)
  const [autoScroll, setAutoScroll] = useState(true)

  useEffect(() => {
    const log = logRef.current
    if (autoScroll && log) log.scrollTop = log.scrollHeight
  }, [props.progress, autoScroll])

  const onLogScroll = ({ currentTarget: log }: UIEvent<HTMLDivElement>) =>
    setAutoScroll(log.scrollTop + log.clientHeight >= log.scrollHeight - 1)

  return (
    <>
      <Modal
        showCloseButton
        onClose={props.onClose}
        className={classNames('progressDialog', props.className)}
      >
        <ModalHeader>{props.title}</ModalHeader>
        {props.children}
        <ModalContent>
          <div className="progressDialog header">
            {t('progress', 'Progress')}:
          </div>
          <div
            className="progressDialog log-box"
            ref={logRef}
            onScroll={onLogScroll}
          >
            {props.progress.map((line, key) => (
              <p key={key} className={`progressDialog log-${lineTone(line)}`}>
                {line}
              </p>
            ))}
          </div>
          {!props.hideProgress && (
            <LinearProgress className="progressDialog linearProgress" />
          )}
        </ModalContent>
      </Modal>
    </>
  )
}
