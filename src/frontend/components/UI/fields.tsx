import {
  Checkbox as MuiCheckbox,
  CheckboxProps,
  InputAdornment,
  Select,
  MenuItem,
  SelectChangeEvent,
  ListItemText,
  Slider
} from '@mui/material'
import { Check, ChevronDown, X } from 'lucide-react'
import { Icon, InfoTooltip, SvgButton } from './basics'
import React, {
  KeyboardEvent,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  FocusEvent,
  ChangeEventHandler
} from 'react'
import { Mark } from '@mui/material/Slider/useSlider.types'
import ContextProvider from 'frontend/state/ContextProvider'
import classNames from 'classnames'
import { SettingRow } from './layout'

/**
 * App checkbox: a desktop-sized, lightly rounded box that fills with the theme
 * accent when checked. Uses custom icons so the corner radius and size stay
 * under our control (MUI's default SVG can't be rounded), and the check mark
 * comes from the shared Icon atom.
 */
export function Checkbox({ className, ...rest }: CheckboxProps) {
  return (
    <MuiCheckbox
      disableRipple
      className={classNames('Checkbox', className)}
      icon={<span className="Checkbox__box" />}
      checkedIcon={
        <span className="Checkbox__box Checkbox__box--checked">
          <Icon glyph={Check} />
        </span>
      }
      {...rest}
    />
  )
}

interface FilterOptionListProps {
  children: ReactNode
  className?: string
}

export function FilterOptionList({
  children,
  className
}: FilterOptionListProps) {
  return (
    <ul className={classNames('FilterOptionList', className)}>{children}</ul>
  )
}

interface FilterOptionProps {
  label: string
  checked: boolean
  onChange: () => void
  onOnly?: () => void
  onlyLabel?: string
}

export function FilterOption({
  label,
  checked,
  onChange,
  onOnly,
  onlyLabel
}: FilterOptionProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLLabelElement>) => {
    const isNativeToggle =
      event.key === ' ' && (event.target as HTMLElement).tagName === 'INPUT'
    if ((event.key === 'Enter' || event.key === ' ') && !isNativeToggle) {
      event.preventDefault()
      onChange()
    }
  }

  return (
    <li className="FilterOption">
      <label className="FilterOption__label" onKeyDown={handleKeyDown}>
        <Checkbox size="small" checked={checked} onChange={onChange} />
        <span className="FilterOption__name">{label}</span>
      </label>
      {onOnly && onlyLabel && (
        <button
          type="button"
          className="FilterOption__only"
          aria-label={`${onlyLabel}: ${label}`}
          onClick={onOnly}
        >
          {onlyLabel}
        </button>
      )}
    </li>
  )
}

interface FormControlProps {
  children: ReactNode
  className?: string
  select?: boolean
  segmented?: boolean
  small?: boolean
  onClear?: () => void
  sideButton?: ReactNode
  leftButton?: ReactNode
}

export const FormControl: React.FC<FormControlProps> = ({
  children,
  className,
  select = false,
  segmented = false,
  small = false,
  onClear,
  sideButton,
  leftButton
}) => {
  return (
    <div
      className={classNames('FormControl', className, {
        'FormControl--select': select,
        'FormControl--segmented': segmented,
        'FormControl--small': small,
        'FormControl--clearable': !!onClear,
        'FormControl--hasSideButton': !!sideButton,
        'FormControl--hasLeftButton': leftButton
      })}
    >
      {leftButton && (
        <span className="FormControl__leftButton" tabIndex={-1}>
          {leftButton}
        </span>
      )}
      {children}
      {select && (
        <span className="FormControl__caret">
          <Icon glyph={ChevronDown} size="sm" />
        </span>
      )}
      {onClear && (
        <button className="FormControl__clear" onClick={onClear} tabIndex={-1}>
          <Icon glyph={X} size="sm" />
        </button>
      )}
      {sideButton && (
        <span
          className="FormControl__sideButton"
          onClick={onClear}
          tabIndex={-1}
        >
          {sideButton}
        </span>
      )}
    </div>
  )
}

interface SelectFieldProps {
  htmlId: string
  value: string
  onChange: (event: SelectChangeEvent) => void
  children: ReactNode
  afterSelect?: ReactNode
  ariaLabel?: string
  label?: string
  description?: ReactNode
  info?: ReactNode
  prompt?: string
  disabled?: boolean
  extraClass?: string
  displayEmpty?: boolean
  /** Icon shown inside, before value. */
  startIcon?: ReactNode
}

export function SelectField({
  htmlId,
  value,
  onChange,
  label,
  description,
  info,
  prompt,
  disabled = false,
  extraClass = '',
  displayEmpty = false,
  afterSelect,
  startIcon,
  ariaLabel,
  children
}: SelectFieldProps) {
  const { isRTL } = useContext(ContextProvider)

  return (
    <div
      className={classNames(`selectFieldWrapper Field ${extraClass}`, {
        isRTL,
        hasStartIcon: !!startIcon
      })}
    >
      {label && (
        <label htmlFor={htmlId}>
          {label}
          {info && <InfoTooltip content={info} label={label} />}
        </label>
      )}
      {description && (
        <span className="selectFieldWrapper__description">{description}</span>
      )}
      <Select
        id={htmlId}
        value={value}
        tabIndex={-1}
        onChange={onChange}
        disabled={disabled}
        displayEmpty={displayEmpty}
        inputProps={ariaLabel ? { 'aria-label': ariaLabel } : undefined}
        startAdornment={
          startIcon ? (
            <InputAdornment position="start">{startIcon}</InputAdornment>
          ) : undefined
        }
        sx={{
          '& .MuiSelect-icon': { display: 'none' },
          '& .MuiOutlinedInput-notchedOutline legend': { width: 0 },
          '& .MuiSelect-select': {
            textAlign: isRTL ? 'right' : 'left'
          }
        }}
      >
        {prompt && <MenuItem value="">{prompt}</MenuItem>}
        {children}
      </Select>
      {afterSelect}
    </div>
  )
}

interface MultiSelectOption {
  value: string
  label: string
}

interface MultiSelectFieldProps {
  htmlId: string
  values: string[]
  options: MultiSelectOption[]
  onChange: (values: string[]) => void
  label?: string
  placeholder?: string
  disabled?: boolean
  extraClass?: string
}

/**
 * Multi-select sibling of SelectField: a dropdown whose menu items carry
 * checkboxes and whose closed state summarises the current selection. Shares
 * SelectField's visual styling so single- and multi-selects match.
 */
export function MultiSelectField({
  htmlId,
  values,
  options,
  onChange,
  label,
  placeholder = '',
  disabled = false,
  extraClass = ''
}: MultiSelectFieldProps) {
  const { isRTL } = useContext(ContextProvider)

  const handleChange = (event: SelectChangeEvent<string[]>) => {
    const value = event.target.value
    onChange(typeof value === 'string' ? value.split(',') : value)
  }

  const renderValue = (selected: string[]) => {
    if (selected.length === 0) {
      return <span className="selectFieldPlaceholder">{placeholder}</span>
    }
    return options
      .filter((option) => selected.includes(option.value))
      .map((option) => option.label)
      .join(', ')
  }

  return (
    <div
      className={classNames(`selectFieldWrapper Field ${extraClass}`, {
        isRTL
      })}
    >
      {label && <label htmlFor={htmlId}>{label}</label>}
      <Select
        id={htmlId}
        multiple
        displayEmpty
        tabIndex={-1}
        value={values}
        onChange={handleChange}
        disabled={disabled}
        renderValue={renderValue}
        sx={{
          '& .MuiSelect-icon': { display: 'none' },
          '& .MuiOutlinedInput-notchedOutline legend': { width: 0 },
          '& .MuiSelect-select': {
            textAlign: isRTL ? 'right' : 'left'
          }
        }}
      >
        {options.map((option) => (
          <MenuItem key={option.value} value={option.value}>
            <Checkbox size="small" checked={values.includes(option.value)} />
            <ListItemText primary={option.label} />
          </MenuItem>
        ))}
      </Select>
    </div>
  )
}

interface SliderFieldProps {
  htmlId: string
  value: number
  onChange?: (value: number) => void
  label?: string
  description?: ReactNode
  disabled?: boolean
  min?: number
  max?: number
  step?: number
  marks?: Mark[]
  showMinMaxMarks?: boolean
}

export function SliderField({
  htmlId,
  value,
  onChange,
  label,
  description,
  disabled = false,
  min,
  max,
  step,
  marks,
  showMinMaxMarks
}: SliderFieldProps) {
  const { isRTL } = useContext(ContextProvider)

  const sliderMarks =
    marks ??
    (showMinMaxMarks
      ? [min ?? 0, max ?? 0].map((value) => ({ value, label: `${value}` }))
      : [])

  return (
    <div
      tabIndex={-1}
      className={classNames('sliderFieldWrapper Field', {
        isRTL,
        'sliderFieldWrapper--withMarks': sliderMarks.length > 0
      })}
    >
      {label && (
        <label tabIndex={-1} htmlFor={htmlId}>
          {label}
        </label>
      )}
      {description && (
        <span className="sliderFieldWrapper__description">{description}</span>
      )}
      <Slider
        className="sliderStyle"
        id={htmlId}
        value={value}
        min={min}
        max={max}
        step={step}
        marks={sliderMarks}
        valueLabelDisplay="auto"
        onChange={(_event, value) => {
          if (!onChange) return

          onChange(Array.isArray(value) ? value[0] : value)
        }}
        disabled={disabled}
      />
    </div>
  )
}

interface RangeSliderProps {
  value: [number, number]
  onChange: (value: [number, number]) => void
  min: number
  max: number
  step?: number
  disabled?: boolean
  /** Current selection shown above the track (e.g. "BRL 0 – 215") */
  valueLabel?: ReactNode
  /** Captions under the track ends */
  minLabel?: ReactNode
  maxLabel?: ReactNode
  ariaLabel?: string
}

/**
 * Themed dual-handle range slider: the track and handles follow the accent
 * colour, the current selection is surfaced above the track and the bounds
 * sit underneath. Wraps MUI's Slider so screens don't restyle it each time.
 */
export function RangeSlider({
  value,
  onChange,
  min,
  max,
  step = 1,
  disabled = false,
  valueLabel,
  minLabel,
  maxLabel,
  ariaLabel
}: RangeSliderProps) {
  return (
    <div className="rangeSlider">
      {valueLabel !== undefined && (
        <span className="rangeSlider__value">{valueLabel}</span>
      )}
      <Slider
        size="small"
        value={value}
        onChange={(_, next) => onChange(next as [number, number])}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        aria-label={ariaLabel}
        className="rangeSlider__slider"
      />
      {(minLabel !== undefined || maxLabel !== undefined) && (
        <div className="rangeSlider__bounds">
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      )}
    </div>
  )
}

interface TextInputFieldProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'onChange'
> {
  htmlId: string
  inputIcon?: ReactNode
  afterInput?: ReactNode
  label?: string
  info?: ReactNode
  placeholder?: string
  extraClass?: string
  warning?: ReactNode
  value: string
  onChange: (newValue: string) => void
}

export const TextInputField = ({
  htmlId,
  label,
  info,
  extraClass = '',
  inputIcon,
  afterInput,
  warning,
  value,
  onChange,
  ...inputProps
}: TextInputFieldProps) => {
  const { isRTL } = useContext(ContextProvider)
  const input = useRef<HTMLInputElement>(null)

  // we have to use an event listener instead of the react
  // onChange callback so it works with the virtual keyboard
  useEffect(() => {
    if (input.current) {
      const element = input.current
      element.value = value
      const handler = () => {
        onChange(element.value)
      }
      element.addEventListener('input', handler)
      return () => {
        element.removeEventListener('input', handler)
      }
    }
    return
  }, [onChange])

  return (
    <div
      className={classNames(`textInputFieldWrapper Field ${extraClass}`, {
        isRTL
      })}
    >
      {label && (
        <label htmlFor={htmlId}>
          {label}
          {info && <InfoTooltip content={info} label={label} />}
        </label>
      )}
      {inputIcon}
      <input
        type="text"
        id={htmlId}
        value={value}
        ref={input}
        {...inputProps}
        // passing this dummy onChange function to avoid a React warning
        // we are handling the change with the eventListener above
        onChange={() => {}}
      />
      {value && warning}
      {afterInput}
    </div>
  )
}

interface TextInputWithIconFieldProps {
  htmlId: string
  value: string
  onChange: (newValue: string) => void
  icon: JSX.Element
  onIconClick: () => void
  afterInput?: ReactNode
  label?: string
  info?: ReactNode
  placeholder?: string
  disabled?: boolean
  extraClass?: string
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void
}

export const TextInputWithIconField = ({
  icon,
  onIconClick,
  disabled = false,
  ...props
}: TextInputWithIconFieldProps) => {
  return (
    <TextInputField
      {...props}
      disabled={disabled}
      inputIcon={
        <SvgButton
          disabled={disabled}
          onClick={onIconClick}
          className="inputIcon"
        >
          {icon}
        </SvgButton>
      }
    />
  )
}

interface Props {
  htmlId: string
  handleChange: ChangeEventHandler<HTMLInputElement>
  value: unknown
  title: string
  disabled?: boolean
  extraClass?: string
  description?: string
  info?: ReactNode
  fading?: boolean
  // Shows the mixed state of a checkbox that controls a list of items.
  indeterminate?: boolean
}

export function ToggleSwitch({
  handleChange,
  value,
  disabled,
  title,
  htmlId,
  extraClass,
  description,
  info,
  fading,
  indeterminate = false
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const infoAsDescription = !description && info

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate
    }
  }, [indeterminate])

  return (
    <SettingRow
      label={title}
      labelAfter={
        !infoAsDescription &&
        info && <InfoTooltip content={info} label={title} />
      }
      description={infoAsDescription ? info : description}
      htmlFor={htmlId}
      className={classNames('ToggleSwitch', extraClass, {
        'ToggleSwitch--disabled': disabled,
        fading
      })}
    >
      <input
        ref={inputRef}
        id={htmlId}
        disabled={disabled}
        checked={Boolean(value)}
        type="checkbox"
        onChange={handleChange}
        aria-label={title}
        aria-checked={indeterminate ? 'mixed' : undefined}
        className="ToggleSwitch__input hiddenCheckbox"
      />
      <label className="ToggleSwitch__track" htmlFor={htmlId} tabIndex={-1}>
        <span className="ToggleSwitch__thumb" />
      </label>
    </SettingRow>
  )
}
