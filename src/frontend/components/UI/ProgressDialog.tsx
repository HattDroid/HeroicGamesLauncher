import { ReactNode, useEffect, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpToLine, WrapText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import Button from './Button'
import { Icon } from './basics'
import { Modal, ModalContent, ModalHeader } from './Modal'
import { ProgressBar } from './UpdateComponent'
import classNames from 'classnames'

const MAX_LINES = 1000

function lineTone(line: string): 'error' | 'warning' | 'info' {
  const lower = line.toLowerCase()
  if (lower.includes(' err')) return 'error'
  if (lower.includes(' warn')) return 'warning'
  return 'info'
}

interface LogPanelProps {
  content: string
  wrap?: boolean
  // Shows the button for wrapping long lines
  onToggleWrap?: () => void
  // Starts at the end instead of the beginning
  startAtEnd?: boolean
}

// Shows the last lines of a log. Follows new lines while scrolled to the end.
export function LogPanel({
  content,
  wrap = false,
  onToggleWrap,
  startAtEnd = false
}: LogPanelProps) {
  const { t } = useTranslation()
  const boxRef = useRef<HTMLDivElement>(null)
  const isPinned = useRef(startAtEnd)
  const [atEnd, setAtEnd] = useState(startAtEnd)
  const [scrollable, setScrollable] = useState(false)

  const allLines = content.split('\n')
  const truncated = allLines.length > MAX_LINES
  const lines = truncated ? ['...', ...allLines.slice(-MAX_LINES)] : allLines

  const syncScrollState = () => {
    const box = boxRef.current
    if (!box) return
    const overflow = box.scrollHeight - box.clientHeight
    isPinned.current = box.scrollTop >= overflow - 8
    setScrollable(overflow > 8)
    setAtEnd(isPinned.current)
  }

  useEffect(() => {
    const box = boxRef.current
    if (box && isPinned.current) box.scrollTop = box.scrollHeight
    syncScrollState()
  }, [content, wrap])

  const jump = () => {
    const box = boxRef.current
    box?.scrollTo({ top: atEnd ? 0 : box.scrollHeight, behavior: 'smooth' })
  }

  const jumpLabel = atEnd
    ? t('setting.log.jump-to-start', 'Jump to the start of the log')
    : t('setting.log.jump-to-end', 'Jump to the end of the log')
  const wrapLabel = t('setting.log.wrap-lines', 'Wrap long lines')

  return (
    <div className="LogPanel">
      {truncated && (
        <span className="LogPanel__hint">
          {t(
            'settings.log.long-log-hint',
            'Log truncated, last 1000 lines are shown!'
          )}
        </span>
      )}
      <div className="LogPanel__wrapper">
        {onToggleWrap && (
          <Button
            className="LogPanel__wrap"
            variant="secondary"
            size="sm"
            icon={<Icon glyph={WrapText} size="md" strokeWidth={2} />}
            onClick={onToggleWrap}
            aria-pressed={wrap}
            title={wrapLabel}
            aria-label={wrapLabel}
          />
        )}
        {scrollable && (
          <Button
            className="LogPanel__jump"
            variant="secondary"
            size="sm"
            icon={
              <Icon
                glyph={atEnd ? ArrowUpToLine : ArrowDownToLine}
                size="md"
                strokeWidth={2}
              />
            }
            onClick={jump}
            title={jumpLabel}
            aria-label={jumpLabel}
          />
        )}
        <div
          className={classNames('LogPanel__box', { 'is-wrapped': wrap })}
          ref={boxRef}
          onScroll={syncScrollState}
        >
          {lines.map((line, key) => (
            <p key={key} className={`LogPanel__line is-${lineTone(line)}`}>
              {line}
            </p>
          ))}
        </div>
      </div>
    </div>
  )
}

interface ProgressDialogProps {
  title: string
  progress: string[]
  onClose: () => void
  children?: ReactNode
  hideProgress?: boolean
}

export function ProgressDialog({
  title,
  progress,
  onClose,
  children,
  hideProgress
}: ProgressDialogProps) {
  const { t } = useTranslation()

  return (
    <Modal showCloseButton onClose={onClose} className="progressDialog">
      <ModalHeader>{title}</ModalHeader>
      {children}
      <ModalContent>
        <div className="progressDialog__header">
          {t('progress', 'Progress')}:
        </div>
        <LogPanel content={progress.join('\n')} startAtEnd />
        {!hideProgress && <ProgressBar className="progressDialog__bar" />}
      </ModalContent>
    </Modal>
  )
}
