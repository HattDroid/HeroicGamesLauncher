/**
 * @jest-environment jsdom
 */
import {
  focusFirstControlIn,
  focusFirstSettingsControl,
  GAMEPAD_SKIP_ATTR,
  getActiveSettingsScope,
  getFocusableControls,
  getPreferredTabList,
  enterSettingsWithGamepad,
  hasSwitchableTablist,
  isTabSwitchingBlocked,
  moveSettingsFocus,
  moveSettingsFocusHorizontal,
  moveFocusSequentially,
  rememberGamepadTabListForFocus,
  scrollTabPanelToTop
} from '../settingsFocus'

const rects = [{ width: 10, height: 10 }] as unknown as DOMRectList

const mockRects = () => {
  jest.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue(rects)
}

const focus = (id: string) => document.getElementById(id)?.focus()
const focusedId = () => document.activeElement?.id

/** Tabs named after their panels, the one with a star is selected */
const tabList = (panels: string[], id = '') => `
  <div role="tablist" data-gamepad-tabs="true" id="${id}">
    ${panels
      .map((panel) => {
        const name = panel.replace('*', '')
        return `<button role="tab" aria-selected="${panel !== name}" aria-controls="tabpanel-${name}">${name}</button>`
      })
      .join('')}
  </div>`

const buildSettings = () => {
  document.body.innerHTML = `
    <div class="settingsPane">
      ${tabList(['wine', '*advanced'])}
      <div role="tabpanel" id="tabpanel-wine" hidden>
        <div class="SettingRow"><div class="SettingRow__control">
          <button id="hidden-button">Hidden</button>
        </div></div>
      </div>
      <div role="tabpanel" id="tabpanel-advanced">
        <div class="SettingRow" id="row-toggle">
          <div class="SettingRow__text"><span class="SettingRow__label">Toggle</span></div>
          <div class="SettingRow__control">
            <span class="InfoTooltip" data-gamepad-skip="true" tabindex="0">i</span>
            <span class="ToggleSwitch">
              <input class="ToggleSwitch__input" id="toggle" type="checkbox" />
              <label class="ToggleSwitch__track"></label>
            </span>
          </div>
        </div>
        <div class="SettingRow" id="row-buttons">
          <div class="SettingRow__control">
            <button id="first-button">First</button>
            <button id="second-button">Second</button>
          </div>
        </div>
        <button id="disabled" disabled>Disabled</button>
      </div>
    </div>
  `
}

describe('settingsFocus', () => {
  beforeEach(() => {
    mockRects()
    buildSettings()
  })

  afterEach(() => {
    jest.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('scopes focus to the active tabpanel and skips the info icon', () => {
    const scope = getActiveSettingsScope()
    expect(scope?.id).toBe('tabpanel-advanced')

    const controls = getFocusableControls(scope!)
    const ids = controls.map((element) => element.id)

    expect(ids).toContain('toggle')
    expect(ids).toContain('first-button')
    expect(ids).not.toContain('hidden-button')
    expect(ids).not.toContain('disabled')
    expect(
      controls.some((element) => element.matches(`[${GAMEPAD_SKIP_ATTR}]`))
    ).toBe(false)
  })

  it('focuses the first toggle before other controls', () => {
    expect(focusFirstSettingsControl()).toBe(true)
    expect(focusedId()).toBe('toggle')
    expect(document.querySelector('#row-toggle')?.classList).toContain(
      'gamepad-focus'
    )
  })

  it('walks controls vertically and horizontally', () => {
    focusFirstControlIn(document.getElementById('tabpanel-advanced')!)
    expect(focusedId()).toBe('toggle')

    moveSettingsFocus(1)
    expect(focusedId()).toBe('first-button')

    moveSettingsFocus(1)
    expect(focusedId()).toBe('second-button')

    moveSettingsFocus(-1)
    expect(focusedId()).toBe('first-button')

    moveSettingsFocusHorizontal(1)
    expect(focusedId()).toBe('second-button')
  })

  it('lets focus leave the panel at the first and last control', () => {
    focusFirstSettingsControl()
    expect(focusedId()).toBe('toggle')

    expect(moveSettingsFocus(-1)).toBe(false)
    expect(focusedId()).toBe('toggle')

    focus('second-button')
    expect(moveSettingsFocus(1)).toBe(false)
  })

  it('does not swallow horizontal moves on a single-control row', () => {
    focus('toggle')

    expect(moveSettingsFocusHorizontal(1)).toBe(false)
    expect(moveSettingsFocusHorizontal(-1)).toBe(false)
  })

  it('walks the focus order out of a slider outside the settings', () => {
    document.body.innerHTML = `
      <div class="discountFilters">
        <button id="before">Before</button>
        <div class="rangeSlider">
          <input type="range" class="Slider" id="thumb" />
        </div>
        <button id="after">After</button>
      </div>
    `

    focus('thumb')

    expect(moveSettingsFocus(1)).toBe(false)
    expect(moveFocusSequentially(1)).toBe(true)
    expect(focusedId()).toBe('after')

    expect(moveFocusSequentially(-1)).toBe(true)
    expect(focusedId()).toBe('thumb')
  })

  it('keeps the sequential walk inside the settings pane', () => {
    document.body.innerHTML = `
      <button id="page-control">Page</button>
      <div class="settingsPane"><button id="pane-control">Pane</button></div>
    `

    focus('pane-control')

    expect(moveFocusSequentially(-1)).toBe(false)
    expect(focusedId()).toBe('pane-control')
  })

  it('does not switch the page tabs from inside a dialog', () => {
    document.body.innerHTML = `
      ${tabList(['*library', 'store'])}
      <div role="tabpanel" id="tabpanel-library"><button id="card">Card</button></div>
      <div class="Modal__backdrop">
        <div class="container">
          <div class="Modal" role="dialog">
            <button id="confirm">Uninstall</button>
          </div>
        </div>
      </div>
    `

    rememberGamepadTabListForFocus(
      document.querySelector<HTMLElement>('[role="tab"]')
    )
    focus('confirm')

    expect(getPreferredTabList()).toBeNull()
  })

  it('keeps switching the tabs owned by the open dialog', () => {
    document.body.innerHTML = `
      ${tabList(['*page', 'page-two'])}
      <div class="Modal__backdrop">
        <div role="dialog" class="Modal">
          ${tabList(['*game', 'saves'], 'dialog-tabs')}
          <div role="tabpanel" id="tabpanel-game">
            <button id="dialog-control">Control</button>
          </div>
        </div>
      </div>
    `

    focus('dialog-control')

    expect(getPreferredTabList()?.id).toBe('dialog-tabs')
  })

  it('forgets the page tablist when another dialog takes the focus', () => {
    document.body.innerHTML = `
      ${tabList(['*library', 'store'])}
      <div class="Modal__backdrop">
        <div role="dialog" class="Modal">
          <button id="confirm">Uninstall</button>
        </div>
      </div>
    `

    rememberGamepadTabListForFocus(
      document.querySelector<HTMLElement>('[role="tab"]')
    )
    rememberGamepadTabListForFocus(document.getElementById('confirm'))

    document.querySelector('.Modal__backdrop')?.remove()
    expect(getPreferredTabList()).toBeNull()
  })

  it('focuses the controlling tablist for the active panel', () => {
    focus('first-button')

    expect(getPreferredTabList()).toBe(
      document.querySelector('[role="tablist"]')
    )
    expect(hasSwitchableTablist()).toBe(true)
  })

  it('prefers the inner tablist when legacy ids collide with the sidebar', () => {
    document.body.innerHTML = `
      <div class="settingsSidebar">
        ${tabList(['advanced', '*advanced'], 'sidebar-list')}
      </div>
      <div class="settingsPane">
        ${tabList(['wine', '*advanced'], 'inner-list')}
        <div role="tabpanel" id="tabpanel-advanced">
          <button id="inner-focus">Focus</button>
        </div>
      </div>
    `

    focus('inner-focus')

    expect(getPreferredTabList()?.id).toBe('inner-list')
  })

  it('is a no-op when nothing has focused a tablist yet', () => {
    expect(getPreferredTabList()).toBeNull()
  })

  it('keeps the last focused tablist after focus leaves it', () => {
    const tab = document.querySelector<HTMLElement>('[role="tab"]')!
    const list = document.querySelector<HTMLElement>('[role="tablist"]')!

    rememberGamepadTabListForFocus(tab)

    const outside = document.createElement('button')
    document.body.append(outside)
    outside.focus()

    expect(getPreferredTabList()).toBe(list)

    list.remove()
    expect(getPreferredTabList()).toBeNull()
  })

  it('associates a route-based settings pane with the sidebar tabs', () => {
    document.body.innerHTML = `
      <div class="settingsSidebar">
        <div role="tablist" data-gamepad-tabs="true" id="section-tabs">
          <button role="tab" id="tab-general" aria-selected="true" aria-controls="tabpanel-general">General</button>
          <button role="tab" id="tab-gamepad" aria-controls="tabpanel-gamepad">Gamepad</button>
        </div>
      </div>
      <div class="settingsPane" id="tabpanel-general" role="tabpanel" aria-labelledby="tab-general">
        <div class="SettingRow"><div class="SettingRow__control">
          <span class="ToggleSwitch">
            <input class="ToggleSwitch__input" id="pane-toggle" type="checkbox" />
            <label class="ToggleSwitch__track"></label>
          </span>
        </div></div>
      </div>
    `

    focus('pane-toggle')

    expect(getPreferredTabList()?.id).toBe('section-tabs')
    expect(hasSwitchableTablist()).toBe(true)
  })

  it('does not fall back when focus is in a non-opted tablist', () => {
    document.body.innerHTML = `
      <div role="tablist" data-gamepad-tabs="true" id="opted">
        <button role="tab" aria-selected="true">Opted one</button>
        <button role="tab">Opted two</button>
      </div>
      <div role="tablist" id="plain">
        <button role="tab" aria-selected="true">Plain one</button>
        <button role="tab">Plain two</button>
      </div>
    `

    rememberGamepadTabListForFocus(
      document.querySelector<HTMLElement>('#opted [role="tab"]')
    )
    document.querySelector<HTMLElement>('#plain [role="tab"]')?.focus()

    expect(getPreferredTabList()).toBeNull()
  })

  it('blocks tab switching in console launch and overlays', () => {
    expect(isTabSwitchingBlocked()).toBe(false)

    document.body.classList.add('console-launching')
    expect(isTabSwitchingBlocked()).toBe(true)
    document.body.classList.remove('console-launching')

    const overlay = document.createElement('div')
    overlay.className = 'consoleLaunchOverlay'
    document.body.append(overlay)
    expect(isTabSwitchingBlocked()).toBe(true)
    overlay.remove()
  })

  it('lets an empty search enter the active panel with Down', () => {
    document.body.innerHTML = `
      <div class="settingsPane">
        <div class="settingsSearchRow"><input id="search" type="text" /></div>
        <div id="panel"><button id="panel-first">First</button></div>
      </div>
    `

    focus('search')

    expect(moveSettingsFocus(1)).toBe(true)
    expect(focusedId()).toBe('panel-first')

    expect(moveSettingsFocus(-1)).toBe(true)
    expect(focusedId()).toBe('search')
    expect(moveSettingsFocus(-1)).toBe(false)
  })

  it('does not switch tabs while a field has focus', () => {
    document.body.innerHTML = `
      ${tabList(['*fields', 'other'])}
      <div role="tabpanel" id="tabpanel-fields">
        <input id="field" type="text" />
      </div>
    `

    focus('field')

    expect(getPreferredTabList()).toBeNull()
    expect(hasSwitchableTablist()).toBe(false)
  })

  it('does not fall back to the outer tabs for a single inner tab', () => {
    document.body.innerHTML = `
      <div class="settingsSidebar">
        ${tabList(['*advanced', 'gamepad'])}
      </div>
      <div class="settingsPane">
        ${tabList(['*advanced'])}
        <div role="tabpanel" id="tabpanel-advanced">
          <button id="single-control">Control</button>
        </div>
      </div>
    `

    focus('single-control')

    expect(getPreferredTabList()).toBeNull()
  })

  it('does not consider a single-tab list switchable', () => {
    document.body.innerHTML = `
      <div role="tablist"><button role="tab" aria-selected="true">Only</button></div>
    `

    expect(getPreferredTabList()).toBeNull()
    expect(hasSwitchableTablist()).toBe(false)
  })

  it('scrolls the controlled panel back to the top', () => {
    const tab = document.querySelector<HTMLElement>(
      '[role="tab"][aria-controls="tabpanel-advanced"]'
    )!
    const panel = document.getElementById('tabpanel-advanced')!
    panel.scrollTop = 240

    scrollTabPanelToTop(tab)

    expect(panel.scrollTop).toBe(0)
  })
})

describe('entering the settings with a controller', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    mockRects()
    document.body.className = ''
    document.body.innerHTML = `
      <div class="settingsNav"><a href="#" id="nav">nav</a></div>
      <input id="search" />
    `
  })

  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
    document.body.innerHTML = ''
    document.body.className = ''
  })

  const addPane = () => {
    const pane = document.createElement('div')
    pane.className = 'settingsPane'
    pane.innerHTML = '<button id="first">First</button>'
    document.body.append(pane)
  }

  it('waits for the page and then focuses it', () => {
    enterSettingsWithGamepad({ current: false }, true)
    jest.advanceTimersByTime(100)
    expect(document.activeElement).toBe(document.body)

    addPane()
    jest.advanceTimersByTime(50)
    expect(focusedId()).toBe('first')
  })

  it('leaves the focus alone without a controller or after a click', () => {
    addPane()
    expect(enterSettingsWithGamepad({ current: false }, false)).toBeUndefined()
    expect(enterSettingsWithGamepad({ current: true }, true)).toBeUndefined()
    expect(document.activeElement).toBe(document.body)
  })

  it('takes over again when the controller is in use', () => {
    addPane()
    document.body.classList.add('gamepad-active')
    focus('nav')
    const tookOver = { current: true }
    enterSettingsWithGamepad(tookOver, true)
    expect(focusedId()).toBe('first')
    expect(tookOver.current).toBe(false)
  })

  it('stops when the search or the mouse is used', () => {
    document.body.classList.add('gamepad-active')
    enterSettingsWithGamepad({ current: false }, true)
    focus('search')
    addPane()
    jest.advanceTimersByTime(500)
    expect(focusedId()).toBe('search')

    document.getElementById('search')!.blur()
    document.querySelector('.settingsPane')!.remove()
    const tookOver = { current: false }
    enterSettingsWithGamepad(tookOver, true)
    tookOver.current = true
    addPane()
    jest.advanceTimersByTime(500)
    expect(document.activeElement).toBe(document.body)
  })
})
