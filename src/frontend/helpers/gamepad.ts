import {
  AppSettings,
  RemappableGamepadAction,
  ValidGamepadAction
} from 'common/types'
import {
  ButtonMapping,
  detectGamepadLayout,
  getMappedButtonFrom,
  readGamepad
} from './gamepadLayouts'
import { VirtualKeyboardController } from './virtualKeyboard'
import {
  clearGamepadRowFocus,
  GAMEPAD_TAB_EVENT,
  getActiveSettingsScope,
  isTabSwitchingBlocked,
  moveFocusSequentially,
  moveSettingsFocus,
  moveSettingsFocusHorizontal,
  MODAL_SELECTOR
} from './settingsFocus'

const SCROLL_REPEAT_DELAY = 50

/*
 * For more documentation, check here https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/wiki/Gamepad-Navigation
 */

let controllerIsDisabled = false
let controllerEnabledInConsole = true
let currentController = -1
let connectedControllers = 0
let webviewHasFocus = false
let gamepadPassthrough = false
let lastGamepadActionAt = 0

const clearGamepadActive = () => {
  document.body.classList.remove('gamepad-active')
  clearGamepadRowFocus()
}

export const toggleWebviewFocus = (focused: boolean) => {
  webviewHasFocus = focused
  if (focused) clearGamepadActive()
}

export const setGamepadPassthrough = (enabled: boolean) => {
  gamepadPassthrough = enabled
}

export const isUsingGamepad = () => currentController !== -1
export const isGamepadConnected = () =>
  connectedControllers > 0 ||
  (typeof navigator !== 'undefined' &&
    Array.from(navigator.getGamepads()).some(Boolean))

export type NavigateDirection = 'up' | 'down' | 'left' | 'right'
type ScrollDirection = 'up' | 'down'

/**
 * High-level commands the host forwards to the focused store webview's
 * preload script (see `src/webviewPreload/index.ts`). The host keeps full
 * ownership of gamepad parsing — the guest only acts on these commands.
 */
export type WebviewCommand =
  | { type: 'navigate'; direction: NavigateDirection }
  | { type: 'scroll'; direction: ScrollDirection }
  | { type: 'click' }
  | { type: 'goBack' }
  | { type: 'goForward' }
  | { type: 'focusSearch' }
  | { type: 'enter' }
  | { type: 'exit' }

/**
 * Registered by `WebView/index.tsx` when a store webview mounts. Lets the
 * gamepad handler forward processed inputs to the guest and trigger host-side
 * actions: exit back to the host sidebar, or focus the URL bar. Note we never
 * move real focus into the webview (that would blur the host and kill gamepad
 * polling) — arming just sends an `enter` command via `send`.
 */
interface WebviewInputTarget {
  send: (cmd: WebviewCommand) => void
  exit: () => void
  focusUrlBar: () => void
}

let webviewTarget: WebviewInputTarget | null = null

export const setWebviewInputTarget = (target: WebviewInputTarget | null) => {
  webviewTarget = target
}

const NAVIGATION_ACTIONS: ValidGamepadAction[] = [
  'padUp',
  'padDown',
  'padLeft',
  'padRight',
  'leftStickUp',
  'leftStickDown',
  'leftStickLeft',
  'leftStickRight'
]

function isSidebarStoreLink(el: Element | null | undefined): boolean {
  const link = el?.closest<HTMLAnchorElement>('a.Sidebar__item')
  return !!link && (link.getAttribute('href')?.includes('/store/') ?? false)
}

/**
 * Decides whether a gamepad press on a store screen should hand control to the
 * webview (arming gamepad forwarding). Two ways in:
 *  - The user got here with the mouse and nothing host-focusable is focused
 *    (focus is on `<body>` or the `<webview>` itself) — any nav/select press
 *    enters. This covers the mouse→controller hand-off.
 *  - The user is on the sidebar "Stores" item/submenu and presses A — the
 *    explicit "re-enter" affordance after leaving with B.
 */
function shouldEnterWebview(action: ValidGamepadAction): boolean {
  if (!webviewTarget || webviewHasFocus) return false
  // Actions that can hand control to a store webview when it isn't driving yet
  if (action !== 'mainAction' && !NAVIGATION_ACTIONS.includes(action)) {
    return false
  }
  const el = document.querySelector<HTMLElement>(':focus')
  if (!el || el === document.body || el.tagName === 'WEBVIEW') return true
  if (action === 'mainAction' && isSidebarStoreLink(el)) return true
  return false
}

function enterWebview() {
  if (!webviewTarget) return
  // Arm forwarding and tell the guest to show its cursor. We deliberately do
  // NOT focus the webview element — see `WebviewInputTarget` docs.
  webviewHasFocus = true
  webviewTarget.send({ type: 'enter' })
}

const WEBVIEW_COMMANDS: Partial<Record<ValidGamepadAction, WebviewCommand>> = {
  mainAction: { type: 'click' },
  enter: { type: 'click' },
  altAction: { type: 'focusSearch' },
  prevPage: { type: 'goBack' },
  nextPage: { type: 'goForward' },
  padUp: { type: 'navigate', direction: 'up' },
  padDown: { type: 'navigate', direction: 'down' },
  padLeft: { type: 'navigate', direction: 'left' },
  padRight: { type: 'navigate', direction: 'right' },
  leftStickUp: { type: 'navigate', direction: 'up' },
  leftStickDown: { type: 'navigate', direction: 'down' },
  leftStickLeft: { type: 'navigate', direction: 'left' },
  leftStickRight: { type: 'navigate', direction: 'right' },
  rightStickUp: { type: 'scroll', direction: 'up' },
  rightStickDown: { type: 'scroll', direction: 'down' }
}

/**
 * Handles an action while a webview has the controller. Returns `false` for
 * actions the host must keep handling itself: `guide` toggles Console Mode.
 */
function handleWebviewAction(action: ValidGamepadAction): boolean {
  if (!webviewTarget || action === 'guide') return false
  const command = WEBVIEW_COMMANDS[action]
  // X focuses the URL bar, which lives in the host's WebviewControls. B hands
  // control back to the host sidebar.
  if (action === 'rightClick') webviewTarget.focusUrlBar()
  else if (action === 'back') webviewTarget.exit()
  else if (command) webviewTarget.send(command)
  return true
}

interface ActionState {
  /** When it was pressed or repeated last, per controller. 0: not pressed */
  triggeredAt: Record<number, number>
  hasRepeated?: boolean
}

let actionStates: Partial<Record<ValidGamepadAction, ActionState>> = {}
let repeatDelay = 0
let initialRepeatDelay = 0

// user preferences, refreshed by `updateGamepadActions`
let stickDeadzone = 0.15
let buttonMapping: ButtonMapping = {}
let guideButtonDisabled = false

export const GAMEPAD_MAPPING_CHANGED_EVENT = 'gamepad-mapping-changed'

// physical button currently bound to an action (user mapping over defaults)
export const getMappedButton = (action: RemappableGamepadAction) =>
  getMappedButtonFrom(buttonMapping, action)

/**
 * Chromium scrolls a newly focused element into view, but it has no idea about
 * sticky headers, so focus can end up hidden behind them. The library and
 * settings items declare a `scroll-margin-block-start` and this call makes the
 * browser honour it after a d-pad/stick move.
 */
function scrollFocusedIntoView() {
  // two frames: the first lets Chromium apply the injected key event and move
  // focus, the second measures the final layout
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body || el.id === 'app') return
      // scroll the item container so its `scroll-margin` clears sticky chrome
      const target =
        el.closest<HTMLElement>('.gameCard, .gameListItem, .SettingRow') ?? el
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
  })
}

// called whenever we update the timings in the settings
export const updateGamepadActions = async () => {
  const settings = await window.api.requestAppSettings()

  stickDeadzone = settings.gamepadDeadzone ?? 0.15
  buttonMapping = settings.gamepadButtonMapping ?? {}
  guideButtonDisabled = settings.disableGuideButton ?? false

  window.dispatchEvent(new Event(GAMEPAD_MAPPING_CHANGED_EVENT))

  repeatDelay = settings.gamepadRepeatDelay
  initialRepeatDelay = settings.gamepadInitialRepeatDelay
  actionStates = {}
}

export const initGamepad = () => {
  window.api
    .requestAppSettings()
    .then((settings: AppSettings) => {
      controllerIsDisabled = settings.disableController || false
      controllerEnabledInConsole =
        settings.enableControllerInConsoleMode ?? true
    })
    .catch(() => {})

  // store the current controllers
  let controllers: number[] = []
  let isPolling = false

  // Chromium does not always replay `gamepadconnected` for pads that were
  // already connected when the renderer started, so seed the list from the
  // snapshot rather than waiting for an event that may never come.
  for (const gamepad of navigator.getGamepads()) {
    if (gamepad) controllers.push(gamepad.index)
  }
  connectedControllers = controllers.length
  isPolling = controllers.length > 0
  if (isPolling) requestAnimationFrame(updateStatus)

  void updateGamepadActions()

  // check if an action should be triggered
  function checkAction(
    action: ValidGamepadAction,
    pressed: boolean,
    controllerIndex: number
  ) {
    const data = (actionStates[action] ??= { triggeredAt: {} })
    const triggeredAt = data.triggeredAt[controllerIndex]

    if (!pressed) {
      data.triggeredAt[controllerIndex] = 0
      data.hasRepeated = false
      return
    }

    const now = Date.now()
    const wasActive = triggeredAt !== 0

    let shouldRepeat = false
    const isNavigation = NAVIGATION_ACTIONS.includes(action)
    if (wasActive && (isNavigation || action.startsWith('rightStick'))) {
      let delay = isNavigation ? repeatDelay : SCROLL_REPEAT_DELAY
      if (isNavigation && !data.hasRepeated) delay += initialRepeatDelay
      if (now - triggeredAt > delay) {
        shouldRepeat = true
        data.hasRepeated = true
      }
    }

    if (!wasActive || shouldRepeat) {
      // update timestamps for repeaters
      data.triggeredAt[controllerIndex] = now

      emitControllerEvent(controllerIndex)
      // Lets CSS draw focus rings for programmatic focus, which does not
      // necessarily match `:focus-visible`.
      document.body.classList.add('gamepad-active')
      lastGamepadActionAt = now
      const el = currentElement()

      // Guide / PS button toggles Console Mode. Many OSes (Steam, Game Bar)
      // intercept it, so the sidebar entry is the reliable fallback.
      // The shortcut can be turned off in Settings → Gamepad.
      if (action === 'guide') {
        if (guideButtonDisabled) return
        if (document.body.classList.contains('console-launching')) return
        const inConsole = window.location.hash.startsWith('#/console')
        window.location.hash = inConsole ? '#/' : '#/console'
        return
      }

      // Back must not leave Console Mode
      if (
        action === 'back' &&
        window.location.hash.startsWith('#/console') &&
        document.body.classList.contains('console-ignore-back')
      ) {
        return
      }

      // Store screens: the mounted webview is the gamepad target. Hand control
      // to it on a mouse→controller hand-off or the explicit A-to-enter from
      // the sidebar; once it's driving, forward processed inputs to the guest
      // preload (`src/webviewPreload/index.ts`) instead of host DOM navigation.
      // `guide` stays host-side (Console Mode).
      if (shouldEnterWebview(action)) {
        if (action === 'mainAction' && isSidebarStoreLink(currentElement())) {
          // Let the sidebar link switch store first, then enter once it settled.
          setTimeout(enterWebview, 150)
        } else {
          enterWebview()
          return
        }
      } else if (webviewHasFocus && handleWebviewAction(action)) {
        return
      }

      // L2/R2 switch tabs. Console Mode owns R2 for sort/quit, so never take
      // those presses there.
      if (action === 'prevTab' || action === 'nextTab') {
        if (isTabSwitchingBlocked()) return
        window.dispatchEvent(
          new CustomEvent(GAMEPAD_TAB_EVENT, {
            detail: { direction: action === 'nextTab' ? 1 : -1 }
          })
        )
        return
      }

      // check special cases for the different actions, more details on the wiki
      switch (action) {
        case 'mainAction':
          if (isSelect() || isMuiSelect()) {
            // selects open on Enter, which also works when the window is
            // zoomed (a synthetic mouse click uses unzoomed coordinates)
            action = 'enter'
          } else if (isGameCard()) {
            break
          } else if (VirtualKeyboardController.isButtonFocused()) {
            action = 'keyboardClick'
          } else if (isTextInput()) {
            // open virtual keyboard if focusing a text input
            VirtualKeyboardController.initOrFocus()
            return
          } else if (isMuiSlider()) {
            // clicking a slider toggles it's focus
            action = 'tab'
          }
          break
        case 'back':
          if (VirtualKeyboardController.isActive()) {
            // closes the keyboard if present
            VirtualKeyboardController.destroy()
            return
          } else if (el?.closest('.MuiDialog-root')) {
            closeDialog()
            return
          } else if (el?.closest('.dropdown')) {
            closeDropdown()
            return
          } else if (isSelect()) {
            // closes the select dropdown and re-focus element
            el?.blur()
            el?.focus()
            return
          } else if (el?.closest('.MuiPopover-root')) {
            action = 'tab'
          } else if (isContextMenu()) {
            action = 'rightClick'
          } else if (insideMuiSlider()) {
            action = 'shiftTab'
          }
          break
        case 'altAction':
          if (isGameCard()) {
            // launch game on pressing Y
            const card = el?.parentElement
            const isInstalled = card?.classList.contains('installed')
            card
              ?.querySelector<HTMLButtonElement>(
                isInstalled ? '.playIcon' : '.downIcon'
              )
              ?.click()
          } else if (VirtualKeyboardController.isActive()) {
            VirtualKeyboardController.space()
            return
          }
          break
        case 'rightClick':
          if (VirtualKeyboardController.isActive()) {
            VirtualKeyboardController.backspace()
            return
          }
          break
        case 'padLeft':
        case 'padRight':
        case 'padUp':
        case 'padDown':
        case 'leftStickDown':
        case 'leftStickLeft':
        case 'leftStickRight':
        case 'leftStickUp':
          if (!el) {
            // if we are not focusing anything, grab focus or we are stuck unable to move around
            document.getElementById('app')?.focus()
          } else {
            switch (action) {
              case 'padLeft':
              case 'leftStickLeft':
                if (isSettingsRow() && moveSettingsFocusHorizontal(-1)) return
                break
              case 'padRight':
              case 'leftStickRight':
                if (isSettingsRow() && moveSettingsFocusHorizontal(1)) return
                break
              case 'padDown':
              case 'leftStickDown':
                if (moveVerticalFocus(1)) return
                // MUI Selects open on arrow down, which is usually not your intention
                // when navigating down with the stick, so we change the action to tab
                if (isMuiSelect() || isMuiDialogCloseButton()) action = 'tab'
                break
              case 'padUp':
              case 'leftStickUp':
                if (moveVerticalFocus(-1)) return
                if (isMuiSelect()) {
                  action = 'shiftTab'
                }
                break
            }
          }
          break
      }

      // Console Mode dialogs handle A themselves (see ConfirmDialog /
      // InstallOverlay); clicking the focused button here too would run the
      // action twice.
      if (
        action === 'mainAction' &&
        document.body.classList.contains('console-modal-open')
      ) {
        return
      }

      if (action === 'mainAction') {
        currentElement()?.click()
      } else if (action === 'keyboardClick') {
        // we have to do this for the keyboard because:
        // simulated clicks break when zoomed in
        // normal `.click()` calls don't work because the buttons are divs
        const button = currentElement()
        const buttonCode = button?.dataset.skbtn
        if (buttonCode) VirtualKeyboardController.typeCharacter(buttonCode)
      } else {
        // we have to tell Electron to simulate key presses
        // so the spatial navigation works
        if (action !== 'rightClick') {
          void window.api.gamepadAction({ action }).then(() => {
            if (NAVIGATION_ACTIONS.includes(action)) scrollFocusedIntoView()
          })
        } else {
          const data = metadata()
          if (data) {
            void window.api.gamepadAction({ action, metadata: data })
          } else {
            console.error(
              'Got controller action that requires metadata, but we have no metadata'
            )
          }
        }
      }
    }
  }

  const currentElement = () => {
    // `<body>` can't be a focus target, so `:focus` would return null there.
    // Reading `activeElement` keeps the "nothing focused" state explicit.
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body || el === document.documentElement) return

    // `#app` is only focused to give spatial navigation a starting point
    if (el.id === 'app') return

    // we can't call `click` in svg elements, so we use its parent
    if (el.tagName === 'svg') return el.parentElement

    return el
  }

  const hasClass = (name: string) =>
    !!currentElement()?.classList.contains(name)
  const parentHasClass = (name: string) =>
    !!currentElement()?.parentElement?.classList.contains(name)

  const isSelect = () => currentElement()?.tagName === 'SELECT'
  const isTextInput = () => {
    const el = currentElement()
    return el instanceof HTMLInputElement && el.type === 'text'
  }
  const isGameCard = () => parentHasClass('gameCard')
  const isContextMenu = () => parentHasClass('MuiMenu-list')
  const isMuiSelect = () => hasClass('MuiSelect-select')
  const isMuiSlider = () => hasClass('MuiSlider-root')
  const insideMuiSlider = () =>
    hasClass('MuiSlider-thumb') || parentHasClass('MuiSlider-thumb')
  const isMuiDialogCloseButton = () =>
    hasClass('MuiIconButton-root') && parentHasClass('MuiDialog-paper')

  function isSettingsRow() {
    const el = currentElement()
    if (!el || !el.closest('.Settings, .settingsDialogContent')) return false

    // An empty search field must not become a dead end: Down enters the
    // active panel, Up leaves it to the spatial navigation. With a query the
    // suggestions own the arrows.
    if (el.closest('.settingsSearchRow')) {
      return el.tagName === 'INPUT' && (el as HTMLInputElement).value === ''
    }

    // Nav and the tab bar keep their own/spatial navigation; only the active
    // settings pane should walk the form sequentially.
    if (
      el.closest('.settingsNav, .settingsSidebar') ||
      el.closest('[role="tablist"]')
    ) {
      return false
    }

    const scope = getActiveSettingsScope()
    if (!scope || !scope.contains(el)) return false

    // Multi-line fields and sliders keep the arrow keys. Single-line text
    // fields navigate vertically: up/down only moves the caret there, which
    // left fields like the Legendary binary path as dead ends.
    if (el.tagName === 'TEXTAREA') return false
    if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'range') {
      return false
    }

    return !insideMuiSlider()
  }

  /**
   * Vertical focus step for the settings form and for MUI sliders. Returns
   * true when the press belongs to the focus order (whether or not it moved)
   * so the caller does not send the arrow key to the control.
   */
  function moveVerticalFocus(direction: 1 | -1): boolean {
    const onSlider = insideMuiSlider()
    if (!onSlider && !isSettingsRow()) return false

    if (moveSettingsFocus(direction)) {
      scrollFocusedIntoView()
      return true
    }
    if (!onSlider) return false

    // A slider outside the settings (the Discounts price and rating filters)
    // has no pane to walk and the arrow keys belong to the slider: keep the
    // sequential focus move, or the value changes and the focus stays trapped.
    if (moveFocusSequentially(direction)) scrollFocusedIntoView()
    return true
  }

  function closeDialog() {
    currentElement()
      ?.closest('.MuiDialog-root')
      ?.querySelector<HTMLButtonElement>('[aria-label="close"]')
      ?.click()
  }

  function closeDropdown() {
    const button = currentElement()
      ?.closest('.dropdownContainer')
      ?.querySelector<HTMLButtonElement>('.dropdownButton')
    // close selection, return focus to button
    button?.click()
    button?.focus()
  }

  function metadata() {
    const el = currentElement()
    if (!el) return
    const rect = el.getBoundingClientRect()
    return {
      elementTag: el.tagName,
      x: Math.round(rect.x + rect.width / 2),
      y: Math.round(rect.y + rect.height / 2)
    }
  }

  // Chromium formats ids differently per platform
  // ("... Vendor: 28de ..." on Windows, "28de-11ff-name" on macOS)
  const isValveGamepad = (gamepad: Gamepad) => /28de/i.test(gamepad.id)

  /**
   * Steam Input adds a virtual gamepad for a real one, so without this each
   * press counts twice. Both have nearly the same timestamp.
   */
  const isMaskedGamepad = (gamepads: (Gamepad | null)[], gamepad: Gamepad) =>
    !isValveGamepad(gamepad) &&
    gamepads.some(
      (other) =>
        other &&
        isValveGamepad(other) &&
        Math.abs(other.timestamp - gamepad.timestamp) <= 10
    )

  // Per axis/controller latch so sticks engage and release with different
  // thresholds. Without it a worn stick parked near the threshold repeats the
  // same direction every frame.
  const STICK_ENGAGE_OFFSET = 0.35
  const STICK_RELEASE_OFFSET = 0.15
  const activeAxes = new Map<string, boolean>()

  function withStickHysteresis(
    axes: readonly number[],
    controllerIndex: number
  ) {
    return axes.map((value, axisIndex) => {
      // only the analog stick axes are normalised; d-pad axes (4+) must keep
      // their raw values because the clone layouts read exact positions
      if (axisIndex > 3) return value

      const key = `${controllerIndex}:${axisIndex}`
      const isActive = activeAxes.get(key) ?? false
      const threshold = isActive
        ? stickDeadzone + STICK_RELEASE_OFFSET
        : stickDeadzone + STICK_ENGAGE_OFFSET
      const nextActive = Math.abs(value) > threshold
      activeAxes.set(key, nextActive)

      // the layouts only compare against a fixed threshold, so a pressed axis
      // is reported as fully tilted
      return nextActive ? Math.sign(value) : 0
    })
  }

  function readControllers() {
    // `document.hasFocus()` (instead of a `window.blur` flag) is intentional:
    // focusing a store <webview> fires `blur` on the host but the window still
    // owns focus, and a blur flag would disable the pad.
    if (!document.hasFocus()) return
    if (isControllerNavDisabled() || gamepadPassthrough) return

    const gamepads = navigator.getGamepads()
    for (const index of controllers) {
      const controller = gamepads[index]
      if (!controller || isMaskedGamepad(gamepads, controller)) continue
      try {
        readGamepad(
          detectGamepadLayout(controller.id),
          controller.buttons,
          withStickHysteresis(controller.axes, index),
          (action, pressed) => checkAction(action, pressed, index),
          buttonMapping
        )
      } catch (error) {
        console.log('Gamepad error:', error)
      }
    }
  }

  // check all the buttons and axes every frame if gamepads are connected
  function updateStatus() {
    readControllers()
    isPolling = controllers.length > 0
    if (isPolling) requestAnimationFrame(updateStatus)
  }

  function connecthandler(e: GamepadEvent) {
    console.log('controller connected event')
    console.log(e)
    // Ignore Logitech's G29 Driving Force Racing Wheel
    if (e.gamepad.id.match(/046d.*c24f/i)) {
      return
    }
    addgamepad(e.gamepad)
  }

  function addgamepad(gamepad: Gamepad) {
    console.log(`Gamepad added: ${JSON.stringify(gamepad.id)}`)
    if (!controllers.includes(gamepad.index)) controllers.push(gamepad.index)
    connectedControllers = controllers.length
    if (!isPolling) {
      isPolling = true
      requestAnimationFrame(updateStatus)
    }
  }

  function disconnecthandler(e: GamepadEvent) {
    removegamepad(e.gamepad)
  }

  function removegamepad(gamepad: Gamepad) {
    console.log(`Gamepad removed: ${gamepad.id}`)

    // remove disconnected controller
    controllers = controllers.filter((idx) => idx !== gamepad.index)
    connectedControllers = controllers.length

    // if controller was the current controller, reset, emit and drop the
    // controller focus styling even when another pad is still connected
    if (gamepad.index === currentController) {
      clearGamepadActive()
      emitControllerEvent(-1)
    }

    if (!controllers.length) clearGamepadActive()
  }

  const onKeyboardInput = () => {
    // Ignore the synthetic keys Heroic sends right after a controller press.
    if (Date.now() - lastGamepadActionAt > 500) clearGamepadActive()
  }

  const onModalFocus = (event: FocusEvent) => {
    const target = event.target as HTMLElement | null
    if (
      target?.closest(MODAL_SELECTOR) &&
      !target.closest('.settingsDialogContent')
    ) {
      clearGamepadActive()
    }
  }

  window.addEventListener('blur', clearGamepadActive)
  window.addEventListener('keydown', onKeyboardInput, true)
  document.addEventListener('focusin', onModalFocus, true)

  function dispatchControllerEvent(id: string) {
    const controllerEvent = new CustomEvent('controller-changed', {
      detail: {
        controllerId: id
      }
    })

    window.dispatchEvent(controllerEvent)
  }

  function emitControllerEvent(controllerIndex: number) {
    // don't emit a change if it didn't change
    if (currentController === controllerIndex) {
      return
    }

    // if disconnected event
    if (controllerIndex === -1) {
      currentController = controllerIndex
      dispatchControllerEvent('')
      return
    }

    // if not disconnected event, look for id
    const gamepads = navigator.getGamepads()
    const gamepad = gamepads[controllerIndex]
    if (!gamepad) {
      return
    }

    currentController = controllerIndex
    dispatchControllerEvent(gamepad.id)

    window.addEventListener(
      'mousemove',
      () => {
        currentController = -1
        clearGamepadActive()
        dispatchControllerEvent('')
      },
      { once: true }
    )
  }

  window.addEventListener('gamepadconnected', connecthandler)
  window.addEventListener('gamepaddisconnected', disconnecthandler)

  window.addEventListener('pointerdown', clearGamepadActive, true)
}

// True when controller nav is blocked
export const isControllerNavDisabled = () => {
  const inConsoleMode = window.location.hash.startsWith('#/console')
  return controllerIsDisabled && !(controllerEnabledInConsole && inConsoleMode)
}

// Entry combo follows the override setting
export const isConsoleEntryDisabled = () =>
  controllerIsDisabled && !controllerEnabledInConsole

export const setControllerEnabledInConsole = (value: boolean) => {
  controllerEnabledInConsole = value
}

export const toggleControllerIsDisabled = (value = !controllerIsDisabled) => {
  controllerIsDisabled = value
}
