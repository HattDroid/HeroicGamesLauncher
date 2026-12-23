import classNames from 'classnames'
import {
  Ban,
  CircleMinus,
  Download,
  Play,
  RefreshCw,
  Square,
  X,
  type LucideIcon
} from 'lucide-react'
import Button, { ButtonVariant } from './Button'
import { Icon, Tooltip } from './basics'

type GameAction =
  | 'play'
  | 'install'
  | 'update'
  | 'stop'
  | 'cancel'
  | 'queue'
  | 'unavailable'
  | 'busy'

const ACTIONS: Record<GameAction, [LucideIcon | null, ButtonVariant]> = {
  play: [Play, 'primary'],
  install: [Download, 'secondary'],
  update: [RefreshCw, 'ghost'],
  stop: [Square, 'dangerSubtle'],
  cancel: [X, 'dangerSubtle'],
  queue: [CircleMinus, 'danger'],
  unavailable: [Ban, 'ghost'],
  busy: [null, 'ghost']
}

interface GameActionButtonProps {
  action: GameAction
  label: string
  title?: string
  disabled?: boolean
  iconOnly?: boolean
  variant?: ButtonVariant
  className?: string
  onClick?: () => void
}

export default function GameActionButton({
  action,
  label,
  title,
  disabled = false,
  iconOnly = false,
  variant,
  className,
  onClick
}: GameActionButtonProps) {
  const [glyph, defaultVariant] = ACTIONS[action]
  const isDisabled = disabled || !onClick
  const showTooltip = iconOnly && !isDisabled

  const button = (
    <Button
      variant={variant ?? defaultVariant}
      title={showTooltip ? undefined : (title ?? label)}
      disabled={isDisabled}
      onClick={onClick}
      className={classNames(
        'GameActionButton',
        `GameActionButton--${action}`,
        className
      )}
      icon={glyph ? <Icon glyph={glyph} size="sm" strokeWidth={2} /> : null}
      aria-label={iconOnly ? label : undefined}
    >
      {iconOnly ? null : label}
    </Button>
  )

  if (!showTooltip) {
    return button
  }

  return (
    <Tooltip content={label} asChild>
      {button}
    </Tooltip>
  )
}
