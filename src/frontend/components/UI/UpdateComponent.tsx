import classNames from 'classnames'
import { useTranslation } from 'react-i18next'

type ProgressTone = 'accent' | 'success' | 'warning'
type ProgressSize = 'sm' | 'md'

interface ProgressBarProps {
  value?: number
  tone?: ProgressTone
  className?: string
  label?: string
  showValue?: boolean
  size?: ProgressSize
}

export function ProgressBar({
  value,
  tone = 'accent',
  className,
  label,
  showValue = false,
  size = 'sm'
}: ProgressBarProps) {
  const indeterminate = value === undefined || Number.isNaN(value)
  const clamped = indeterminate ? 0 : Math.min(100, Math.max(0, value))

  return (
    <div
      className={classNames('ProgressBar', `ProgressBar--${size}`, className)}
    >
      <div
        className={classNames('ProgressBar__track', `ProgressBar--${tone}`, {
          'ProgressBar--indeterminate': indeterminate
        })}
        role="progressbar"
        aria-valuenow={indeterminate ? undefined : Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className="ProgressBar__fill"
          style={indeterminate ? undefined : { width: `${clamped}%` }}
        />
      </div>
      {showValue && !indeterminate && (
        <span className="ProgressBar__value">{Math.round(clamped)}%</span>
      )}
    </div>
  )
}

interface UpdateComponentProps {
  message?: string
  progress?: number
  inline?: boolean
}

export function UpdateComponent({
  message,
  progress,
  inline = false
}: UpdateComponentProps) {
  const { t } = useTranslation()
  if (message === undefined) {
    message = t('loading.default')
  }

  return (
    <div
      className={`UpdateComponent${inline ? ' UpdateComponent--inline' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="UpdateComponent__body">
        {message && <span className="UpdateComponent__message">{message}</span>}
        <ProgressBar
          value={progress}
          label={message}
          showValue={progress !== undefined}
        />
      </div>
    </div>
  )
}
