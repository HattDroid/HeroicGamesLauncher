import SliderField from 'frontend/components/UI/SliderField'
import { updateGamepadActions } from 'frontend/helpers/gamepad'
import useSetting from 'frontend/hooks/useSetting'
import { useTranslation } from 'react-i18next'
import { Button, SelectField, SettingRow } from 'frontend/components/UI'
import {
  DEFAULT_GAMEPAD_BUTTONS,
  detectGamepadLayout,
  type GamepadLayout
} from 'frontend/helpers/gamepadLayouts'
import { type RemappableGamepadAction } from 'common/types'
import { MenuItem } from '@mui/material'
import { useEffect, useState } from 'react'
import { useControllerBattery } from 'frontend/hooks/useControllerBattery'
import './DetectedControllers.css'

export const GamepadDeadzone = () => {
  const { t } = useTranslation()
  const [deadzone, setDeadzone] = useSetting('gamepadDeadzone', 0.15)

  return (
    <SliderField
      htmlId="gamepadDeadzone"
      value={deadzone}
      step={0.05}
      min={0}
      max={0.35}
      onChange={(value) => {
        setDeadzone(value)
        updateGamepadActions()
      }}
      label={t('setting.gamepad-deadzone', 'Stick deadzone')}
      marks={[
        { value: 0, label: '0' },
        { value: 0.35, label: '0.35' }
      ]}
    />
  )
}

export const GamePadDelayRepeat = () => {
  const { t } = useTranslation()
  const [activationDelay, setActivationDelay] = useSetting(
    'gamepadInitialRepeatDelay',
    250
  )
  const [repeatDelay, setRepeatDelay] = useSetting('gamepadRepeatDelay', 50)

  return (
    <div
      tabIndex={-1}
      style={{ display: 'flex', flexDirection: 'column', flexGrow: 1 }}
    >
      <SliderField
        htmlId="gamePadDelayRepeat"
        value={activationDelay}
        step={10}
        min={50}
        max={500}
        onChange={(value) => {
          setActivationDelay(value)
          updateGamepadActions()
        }}
        label={t(
          'setting.gamepad-initial-repeat-delay',
          'Gamepad input initial repeat delay'
        )}
        marks={[
          { value: 50, label: '50 ms' },
          { value: 500, label: '500 ms' }
        ]}
      />

      <SliderField
        htmlId="gamePadRepeatRate"
        value={repeatDelay}
        step={5}
        min={5}
        max={150}
        onChange={(value) => {
          setRepeatDelay(value)
          updateGamepadActions()
        }}
        label={t(
          'setting.gamepad-repeat-frequency',
          'Gamepad input repeat frequency'
        )}
        marks={[
          { value: 5, label: '5 ms' },
          { value: 150, label: '150 ms' }
        ]}
      />
    </div>
  )
}

const ACTIONS: RemappableGamepadAction[] = [
  'mainAction',
  'back',
  'altAction',
  'rightClick',
  'prevPage',
  'nextPage',
  'prevTab',
  'nextTab',
  'enter',
  'guide'
]

const BUTTONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'A / Cross' },
  { value: 1, label: 'B / Circle' },
  { value: 2, label: 'X / Square' },
  { value: 3, label: 'Y / Triangle' },
  { value: 4, label: 'L1 / LB' },
  { value: 5, label: 'R1 / RB' },
  { value: 6, label: 'L2 / LT' },
  { value: 7, label: 'R2 / RT' },
  { value: 8, label: 'View / Share' },
  { value: 9, label: 'Menu / Options' },
  { value: 10, label: 'L3' },
  { value: 11, label: 'R3' },
  { value: 16, label: 'Guide / PS' }
]

export const GamepadButtonMapping = () => {
  const { t } = useTranslation()
  const [mapping, setMapping] = useSetting('gamepadButtonMapping', {})

  // keys are written as literal `t()` calls so i18next-parser keeps them
  const labels: Record<RemappableGamepadAction, string> = {
    mainAction: t('settings.gamepad.button.main', 'Confirm / select'),
    back: t('settings.gamepad.button.back', 'Back'),
    altAction: t('settings.gamepad.button.alt', 'Play / install game'),
    rightClick: t('settings.gamepad.button.context', 'Options menu'),
    prevPage: t('settings.gamepad.button.prevPage', 'Page up'),
    nextPage: t('settings.gamepad.button.nextPage', 'Page down'),
    prevTab: t('settings.gamepad.button.prevTab', 'Previous tab'),
    nextTab: t('settings.gamepad.button.nextTab', 'Next tab'),
    enter: t('settings.gamepad.button.enter', 'Submit / open keyboard'),
    guide: t('settings.gamepad.button.guide', 'Console mode')
  }

  const resolve = (action: RemappableGamepadAction) =>
    mapping[action] === undefined
      ? DEFAULT_GAMEPAD_BUTTONS[action]
      : mapping[action]

  const update = (action: RemappableGamepadAction, value: string) => {
    const button = value === 'none' ? null : Number(value)
    const next: Partial<Record<RemappableGamepadAction, number | null>> = {
      ...mapping,
      [action]: button
    }

    if (button !== null) {
      // a physical button can only drive one action, so free it from the
      // action that was using it
      for (const other of ACTIONS) {
        if (other !== action && resolve(other) === button) {
          next[other] = null
        }
      }
    }

    setMapping(next)
    updateGamepadActions()
  }

  const reset = () => {
    setMapping({})
    updateGamepadActions()
  }

  return (
    <div className="gamepadButtonMapping">
      {ACTIONS.map((action) => (
        <SelectField
          key={action}
          htmlId={`gamepad-binding-${action}`}
          label={labels[action]}
          value={String(resolve(action) ?? 'none')}
          onChange={(event) => update(action, event.target.value)}
        >
          {BUTTONS.map((button) => (
            <MenuItem key={button.value} value={String(button.value)}>
              {button.label}
            </MenuItem>
          ))}
          <MenuItem value="none">
            {t('settings.gamepad.button.unbound', 'Not bound')}
          </MenuItem>
        </SelectField>
      ))}
      <Button variant="ghost" size="sm" onClick={reset}>
        {t('settings.gamepad.button.reset', 'Reset to defaults')}
      </Button>
    </div>
  )
}

const readControllers = () =>
  Array.from(navigator.getGamepads()).filter((pad): pad is Gamepad => !!pad)

// Chromium reports "... Vendor: 054c Product: 0ce6 ..." on Windows/Linux and
// "054c-0ce6-name" on macOS
const parseVendorProduct = (id: string) => {
  const labelled = id.match(
    /Vendor:\s*([0-9a-f]{4})\s*Product:\s*([0-9a-f]{4})/i
  )
  if (labelled) {
    return {
      vendor: labelled[1].toLowerCase(),
      product: labelled[2].toLowerCase()
    }
  }

  const dashed = id.match(/^([0-9a-f]{4})-([0-9a-f]{4})/i)
  if (dashed) {
    return { vendor: dashed[1].toLowerCase(), product: dashed[2].toLowerCase() }
  }

  return { vendor: '', product: '' }
}

const LAYOUT_LABELS: Record<GamepadLayout, string> = {
  standard: 'Standard (Xbox / PlayStation)',
  nintendo: 'Nintendo',
  gamecube: 'GameCube',
  'ps3-clone': 'PS3 clone',
  'n64-clone': 'N64 clone',
  genius: 'Genius'
}

const batteryStatusLabel = (
  status: string,
  t: (key: string, fallback: string) => string
) => {
  switch (status) {
    case 'Charging':
      return t('settings.gamepad.detected.charging', 'Charging')
    case 'Discharging':
      return t('settings.gamepad.detected.discharging', 'On battery')
    case 'Full':
      return t('settings.gamepad.detected.full', 'Full')
    default:
      return status
  }
}

export const DetectedControllers = () => {
  const { t } = useTranslation()
  const [controllers, setControllers] = useState(readControllers)
  const batteries = useControllerBattery()

  useEffect(() => {
    const refresh = () => setControllers(readControllers())
    window.addEventListener('gamepadconnected', refresh)
    window.addEventListener('gamepaddisconnected', refresh)

    // Chromium keeps every slot as `null` until the pad is used for the first
    // time in this document, and it does not always fire `gamepadconnected`,
    // so poll while the card is open.
    const interval = window.setInterval(refresh, 1000)
    refresh()

    return () => {
      window.removeEventListener('gamepadconnected', refresh)
      window.removeEventListener('gamepaddisconnected', refresh)
      window.clearInterval(interval)
    }
  }, [])

  if (!controllers.length && !batteries.length) {
    return (
      <p className="detectedControllers__empty">
        {t(
          'settings.gamepad.detected.empty',
          'No controller detected. Press a button on it so the system reports it.'
        )}
      </p>
    )
  }

  const copyDetails = () => {
    const controllerLines = controllers.map((pad) => {
      const { vendor, product } = parseVendorProduct(pad.id)
      return [
        `id: ${pad.id}`,
        `index: ${pad.index}`,
        `mapping: ${pad.mapping || 'none'}`,
        `vendor: ${vendor || 'unknown'}`,
        `product: ${product || 'unknown'}`,
        `heroic layout: ${detectGamepadLayout(pad.id)}`
      ].join('\n')
    })

    const batteryLines = batteries.map(
      (battery) =>
        `battery: ${battery.name} ${battery.capacity}% (${battery.status})`
    )

    void window.api.clipboardWriteText(
      [...controllerLines, ...batteryLines].join('\n\n')
    )
  }

  const controllerRows = controllers.flatMap((pad) => {
    const { vendor, product } = parseVendorProduct(pad.id)
    const key = `pad-${pad.index}`

    return [
      <SettingRow
        key={`${key}-device`}
        label={t('settings.gamepad.detected.device', 'Device')}
      >
        <span>{pad.id.split(' (')[0] || pad.id}</span>
      </SettingRow>,
      <SettingRow
        key={`${key}-vendor`}
        label={t('settings.gamepad.detected.vendor', 'Vendor / product')}
      >
        <span>{vendor ? `${vendor} / ${product}` : '—'}</span>
      </SettingRow>,
      <SettingRow
        key={`${key}-mapping`}
        label={t('settings.gamepad.detected.mapping', 'Browser mapping')}
      >
        <span>
          {pad.mapping || t('settings.gamepad.detected.custom', 'Custom')}
        </span>
      </SettingRow>,
      <SettingRow
        key={`${key}-layout`}
        label={t('settings.gamepad.detected.layout', 'Heroic layout')}
      >
        <span>{LAYOUT_LABELS[detectGamepadLayout(pad.id)]}</span>
      </SettingRow>,
      <SettingRow
        key={`${key}-slot`}
        label={t('settings.gamepad.detected.index', 'Slot')}
      >
        <span>{pad.index}</span>
      </SettingRow>,
      <SettingRow
        key={`${key}-id`}
        label={t('settings.gamepad.detected.id', 'System id')}
        layout="stacked"
      >
        <code className="detectedControllers__id">{pad.id}</code>
      </SettingRow>
    ]
  })

  return (
    <>
      {!controllers.length && (
        <p className="detectedControllers__empty">
          {t(
            'settings.gamepad.detected.notReported',
            'The system reports a battery, but the controller is not visible to Heroic yet. Press a button on it.'
          )}
        </p>
      )}
      {controllerRows}
      {batteries.map((battery) => (
        <SettingRow
          key={`battery-${battery.name}`}
          label={t('settings.gamepad.detected.battery', 'Battery')}
          layout="stacked"
        >
          <span>
            {battery.capacity}% · {batteryStatusLabel(battery.status, t)}{' '}
            <span className="detectedControllers__id">{battery.name}</span>
          </span>
        </SettingRow>
      ))}
      <div className="detectedControllers__actions">
        <Button variant="ghost" size="sm" onClick={copyDetails}>
          {t('settings.gamepad.detected.copy', 'Copy details')}
        </Button>
      </div>
    </>
  )
}
