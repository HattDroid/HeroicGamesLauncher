import {
  type LucideIcon,
  ExternalLink,
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  Info,
  TriangleAlert
} from 'lucide-react'
import React, {
  ReactElement,
  ReactNode,
  MouseEvent,
  AnchorHTMLAttributes,
  useEffect,
  useRef,
  useState
} from 'react'
import { Tooltip as MuiTooltip, CircularProgress } from '@mui/material'
import { NavLink } from 'react-router-dom'
import EpicLogo from 'frontend/assets/epic-logo.svg?react'
import GOGLogo from 'frontend/assets/gog-logo.svg?react'
import SideLoad from 'frontend/assets/heroic-icon.svg?react'
import AmazonLogo from 'frontend/assets/amazon-logo.svg?react'
import ZoomLogo from 'frontend/assets/zoom-logo.svg?react'
import ItchioLogo from 'frontend/assets/itchio-logo.svg?react'
import SteamLogo from 'frontend/assets/steam-logo.svg?react'
import HumbleBundleLogo from 'frontend/assets/humble-bundle-logo.svg?react'
import { Runner } from 'common/types'
import { faApple, faLinux, faWindows } from '@fortawesome/free-brands-svg-icons'
import {
  IconDefinition,
  faGlobe,
  faCircleInfo
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import classNames from 'classnames'

type IconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

const SIZES: Record<IconSize, number> = {
  xs: 14,
  sm: 16,
  md: 18,
  lg: 20,
  xl: 26
}

const DEFAULT_STROKE = 1.75

interface IconProps {
  glyph: LucideIcon
  size?: IconSize
  strokeWidth?: number
  className?: string
  label?: string
  fill?: string
  fillOpacity?: number
  'data-tour'?: string
}

export function Icon({
  glyph: Glyph,
  size = 'lg',
  strokeWidth,
  className,
  label,
  fill = 'none',
  fillOpacity,
  'data-tour': dataTour
}: IconProps) {
  return (
    <Glyph
      className={className}
      size={SIZES[size]}
      strokeWidth={strokeWidth ?? DEFAULT_STROKE}
      fill={fill}
      {...(fillOpacity === undefined ? {} : { fillOpacity })}
      {...(dataTour === undefined ? {} : { 'data-tour': dataTour })}
      aria-hidden={label ? undefined : true}
      aria-label={label}
    />
  )
}

type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right'

interface TooltipProps {
  content: ReactNode
  children: ReactElement
  placement?: TooltipPlacement
  asChild?: boolean
}

export function Tooltip({
  content,
  children,
  placement = 'top',
  asChild = false
}: TooltipProps) {
  return (
    <MuiTooltip
      title={<span className="Tooltip__content">{content}</span>}
      arrow
      placement={placement}
      enterTouchDelay={0}
      leaveTouchDelay={6000}
      classes={{ tooltip: 'Tooltip__popper' }}
    >
      {asChild ? children : <span className="Tooltip__anchor">{children}</span>}
    </MuiTooltip>
  )
}

interface SvgButtonProps {
  onClick: (e: MouseEvent) => void
  children: JSX.Element
  className?: string
  disabled?: boolean
  title?: string
}

export function SvgButton({
  onClick,
  children,
  className = '',
  disabled = false,
  title = undefined
}: SvgButtonProps) {
  return (
    <button
      title={title}
      disabled={disabled}
      className={`svg-button ${className}`}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  children: ReactNode
  external?: boolean
  glyph?: LucideIcon
  className?: string
}

export function Link({
  children,
  external = false,
  glyph,
  className,
  target,
  rel,
  ...rest
}: LinkProps) {
  const Glyph = glyph ?? (external ? ExternalLink : undefined)

  return (
    <a
      className={classNames('Link', className)}
      target={target ?? (external ? '_blank' : undefined)}
      rel={rel ?? (external ? 'noreferrer' : undefined)}
      {...rest}
    >
      <span className="Link__label">{children}</span>
      {Glyph && <Icon glyph={Glyph} size="sm" className="Link__icon" />}
    </a>
  )
}

interface BackButtonProps {
  to: string
  label: string
  iconOnly?: boolean
  className?: string
}

export function BackButton({
  to,
  label,
  iconOnly = false,
  className
}: BackButtonProps) {
  return (
    <NavLink
      to={to}
      title={label}
      aria-label={iconOnly ? label : undefined}
      className={classNames(
        'BackButton',
        { 'BackButton--iconOnly': iconOnly },
        className
      )}
    >
      <Icon glyph={ArrowLeft} size="md" />
      {!iconOnly && <span className="BackButton__label">{label}</span>}
    </NavLink>
  )
}

type BadgeVariant =
  | 'neutral'
  | 'strong'
  | 'accent'
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'brand'
  | 'gradient'

interface BadgeProps {
  children: ReactNode
  variant?: BadgeVariant
  glyph?: LucideIcon
  title?: string
  /** Accessible label for badges whose title carries extra meaning. */
  ariaLabel?: string
  className?: string
  onOverlay?: boolean
}

export function Badge({
  children,
  variant = 'neutral',
  glyph,
  title,
  ariaLabel,
  className,
  onOverlay = false
}: BadgeProps) {
  return (
    <span
      className={classNames(
        'Badge',
        `Badge--${variant}`,
        { 'Badge--onOverlay': onOverlay },
        className
      )}
      title={title}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
    >
      {glyph && <Icon glyph={glyph} size="xs" />}
      {children}
    </span>
  )
}

interface CountBadgeProps {
  count: number
  label?: string
  className?: string
}

export function CountBadge({
  count,
  label,
  className
}: CountBadgeProps) {
  if (count <= 0) return null

  return (
    <span
      className={classNames('CountBadge', className)}
      aria-label={label}
      title={label}
    >
      {count}
    </span>
  )
}

interface ChipProps {
  children: ReactNode
  icon?: ReactNode
  active?: boolean
  title?: string
  className?: string
  onClick?: () => void
}

export function Chip({
  children,
  icon,
  active = false,
  title,
  className,
  onClick
}: ChipProps) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      className={classNames('Chip', className, { 'Chip--active': active })}
      onClick={onClick}
    >
      {icon}
      <span>{children}</span>
    </button>
  )
}

interface DividerProps {
  className?: string
}

export function Divider({ className }: DividerProps) {
  return <hr className={classNames('Divider', className)} />
}

interface SkeletonProps {
  width?: string
  height?: string
  radius?: string
  className?: string
}

export function Skeleton({
  width = '100%',
  height = '1em',
  radius = '8px',
  className
}: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={classNames('Skeleton', className)}
      style={{ width, height, borderRadius: radius }}
    />
  )
}

export type AlertVariant = 'neutral' | 'info' | 'success' | 'warning' | 'error'

const GLYPHS: Record<AlertVariant, LucideIcon> = {
  neutral: Info,
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  error: CircleAlert
}

interface AlertProps {
  children: ReactNode
  variant?: AlertVariant
  title?: string
  glyph?: LucideIcon
  actions?: ReactNode
  actionsPlacement?: 'inline' | 'block'
  className?: string
}

export function Alert({
  children,
  variant = 'neutral',
  title,
  glyph,
  actions,
  actionsPlacement = 'inline',
  className
}: AlertProps) {
  const Glyph = glyph ?? GLYPHS[variant]

  return (
    <div
      className={classNames('Alert', `Alert--${variant}`, className)}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <Icon glyph={Glyph} size="lg" className="Alert__icon" />
      <div className="Alert__body">
        {title && <span className="Alert__title">{title}</span>}
        <span className="Alert__message">{children}</span>
        {actions && actionsPlacement === 'block' && (
          <div className="Alert__actions Alert__actions--block">{actions}</div>
        )}
      </div>
      {actions && actionsPlacement === 'inline' && (
        <div className="Alert__actions">{actions}</div>
      )}
    </div>
  )
}

const logos: Partial<Record<Runner, typeof EpicLogo>> = {
  legendary: EpicLogo,
  gog: GOGLogo,
  nile: AmazonLogo,
  zoom: ZoomLogo,
  itchio: ItchioLogo,
  steam: SteamLogo,
  'humble-bundle': HumbleBundleLogo
}

type StoreLogosProps = { runner: Runner; className?: string }

export function StoreLogos({
  runner,
  className = 'store-icon'
}: StoreLogosProps) {
  const Logo = logos[runner] ?? SideLoad
  return <Logo className={className} />
}

interface StoreBadgeProps {
  runner: Runner
  title?: string
  className?: string
}

export function StoreBadge({
  runner,
  title,
  className
}: StoreBadgeProps) {
  return (
    <span
      className={classNames('StoreBadge', className)}
      title={title}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <span className="StoreBadge__mark" aria-hidden="true">
        <StoreLogos runner={runner} className="StoreBadge__logo" />
      </span>
    </span>
  )
}

type PlatformKey = 'windows' | 'mac' | 'linux' | 'browser'

const ALIASES: Record<string, PlatformKey> = {
  windows: 'windows',
  win32: 'windows',
  mac: 'mac',
  osx: 'mac',
  macos: 'mac',
  linux: 'linux',
  browser: 'browser'
}

const PLATFORMS: Record<PlatformKey, { label: string; icon: IconDefinition }> =
  {
    windows: { label: 'Windows', icon: faWindows },
    mac: { label: 'macOS', icon: faApple },
    linux: { label: 'Linux', icon: faLinux },
    browser: { label: 'Browser', icon: faGlobe }
  }

interface PlatformIconProps {
  platform: string
  className?: string
}

export function PlatformIcon({
  platform,
  className
}: PlatformIconProps) {
  const key = ALIASES[platform.toLowerCase()]
  if (!key) return null

  const { label, icon } = PLATFORMS[key]

  return (
    <span
      className={classNames('PlatformIcon', className)}
      role="img"
      aria-label={label}
      title={label}
    >
      <FontAwesomeIcon icon={icon} />
    </span>
  )
}

interface InfoIconProps {
  text: string
}

export function InfoIcon({ text }: InfoIconProps) {
  return (
    <div className="InfoIcon">
      <FontAwesomeIcon className="helpIcon" icon={faCircleInfo} title={text} />
      <span>{text}</span>
    </div>
  )
}

interface InfoTooltipProps {
  content: ReactNode
  label?: string
  className?: string
}

export function InfoTooltip({
  content,
  label,
  className
}: InfoTooltipProps) {
  return (
    <MuiTooltip
      title={<span className="InfoTooltip__content">{content}</span>}
      arrow
      enterTouchDelay={0}
      leaveTouchDelay={6000}
      classes={{ tooltip: 'InfoTooltip__popper' }}
    >
      <span
        className={classNames('InfoTooltip', className)}
        data-gamepad-skip="true"
        tabIndex={0}
        role="note"
        aria-label={label}
      >
        <Icon glyph={Info} size="sm" />
      </span>
    </MuiTooltip>
  )
}

interface PopoverComponentProps {
  item: React.ReactElement
  children: React.ReactElement | React.ReactNode | React.ReactNode[]
}

export const PopoverComponent: React.FC<PopoverComponentProps> = ({
  item,
  children
}) => {
  const [open, setOpen] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)

  const handleClick = () => {
    setOpen(!open)
  }

  useEffect(() => {
    if (open) {
      // add a click listener to close the popover when clicking outside
      const callback = (event: MouseEvent) => {
        if (!wrapper.current!.contains(event.target as HTMLElement)) {
          setOpen(false)
        }
      }

      document.addEventListener('click', callback)

      return () => {
        // remove the listener when the popover is closed
        document.removeEventListener('click', callback)
      }
    } else {
      return () => ''
    }
  }, [open])

  return (
    <div className="popover-wrapper" ref={wrapper}>
      {React.cloneElement(item, {
        onClick: handleClick,
        style: { cursor: 'pointer' }
      })}
      {open && (
        <div id={item.props.id} className="popover">
          {children}
        </div>
      )}
    </div>
  )
}

interface InfoBoxProps {
  children: React.ReactElement | React.ReactNode | React.ReactNode[]
  text: string
}

export function InfoBox({ children, text }: InfoBoxProps) {
  const { t } = useTranslation()

  /*
    keys to parse
      t('infobox.help', 'Help')
      t('infobox.requirements')
      t('infobox.warning', 'Warning')
    */

  return (
    <PopoverComponent
      item={
        <span className="helpLink">
          <Icon glyph={Info} size="md" />
          <span>{t(text)}</span>
        </span>
      }
    >
      <div className="poppedElement">{children}</div>
    </PopoverComponent>
  )
}

interface TextWithProgressProps {
  text: string
  onClick?: () => void
}

export function TextWithProgress({ text, onClick }: TextWithProgressProps) {
  return (
    <div
      className="textWithProgress"
      role={onClick ? 'button' : 'status'}
      onClick={onClick}
    >
      <CircularProgress className="progress" color="inherit" size={20} />
      <span className="feedback-text">{text}</span>
    </div>
  )
}

type MenuItemTone = 'default' | 'danger'

interface MenuItemProps {
  children: ReactNode
  glyph?: LucideIcon
  icon?: ReactNode
  tone?: MenuItemTone
  disabled?: boolean
  title?: string
  className?: string
  onClick?: () => void
}

export function MenuItem({
  children,
  glyph,
  icon,
  tone = 'default',
  disabled = false,
  title,
  className,
  onClick
}: MenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={classNames('MenuItem', `MenuItem--${tone}`, className)}
    >
      <span className="MenuItem__icon">
        {glyph ? <Icon glyph={glyph} size="md" /> : icon}
      </span>
      <span className="MenuItem__label">{children}</span>
    </button>
  )
}

function toneFor(value?: string | null) {
  const parsed = Number(value)

  if (!value || Number.isNaN(parsed)) {
    return 'unknown'
  }
  if (parsed > 66) {
    return 'high'
  }
  if (parsed < 33) {
    return 'low'
  }
  return 'mid'
}

export function ScoreValue({
  value,
  className
}: {
  value?: string | null
  className?: string
}) {
  return (
    <span
      className={classNames(
        'Score__value',
        `Score__value--${toneFor(value)}`,
        className
      )}
    >
      {value ?? '?'}
    </span>
  )
}
