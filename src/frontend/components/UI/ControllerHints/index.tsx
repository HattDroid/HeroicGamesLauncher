import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import ContextProvider from 'frontend/state/ContextProvider'
import {
  GAMEPAD_MAPPING_CHANGED_EVENT,
  getMappedButton
} from 'frontend/helpers/gamepad'
import { detectGamepadLayout } from 'frontend/helpers/gamepadLayouts'
import {
  GAMEPAD_TABLIST_EVENT,
  hasSwitchableTablist
} from 'frontend/helpers/settingsFocus'

import './index.css'

// glyphs exist for buttons 0-11 only
const readBoundButtons = () => ({
  main: getMappedButton('mainAction'),
  back: getMappedButton('back'),
  context: getMappedButton('rightClick'),
  alt: getMappedButton('altAction'),
  prev: getMappedButton('prevPage'),
  next: getMappedButton('nextPage'),
  prevTab: getMappedButton('prevTab'),
  nextTab: getMappedButton('nextTab')
})

function ButtonGlyph({ index }: { index: number | null }) {
  if (index === null || index > 11) return null
  return <i className="buttonImage" data-button={index} />
}

// What the buttons do at the moment, empty when they do nothing
interface Hints {
  main?: string // A / Cross
  back?: string // B / Circle
  context?: string // X / Square
  alt?: string // Y / Triangle
}

const getLayout = (controller: string) => {
  if (/054c.*0ce6/i.test(controller)) return 'ps5'
  if (/054c|PS3|0268|'2563.*0523/i.test(controller)) return 'ps4'
  if (/28de.*11ff/.test(controller)) return 'steam-deck'
  return /microsoft|xbox/i.test(controller) ? 'xbox' : 'steam-deck'
}

export default function ControllerHints() {
  const { activeController } = useContext(ContextProvider)
  const [hints, setHints] = useState<Hints>({})
  const [canGoBack, setCanGoBack] = useState(false)
  const [hasTablist, setHasTablist] = useState(false)
  const [boundButtons, setBoundButtons] = useState(readBoundButtons)
  const location = useLocation()
  const { t } = useTranslation()

  const inWebview = ['/store/', '/loginweb/', '/store-page'].some((path) =>
    location.pathname.startsWith(path)
  )

  const getHintsFor = (target: HTMLElement): Hints => {
    const classes = target.classList
    const select = t('controller.hints.select', 'Select')
    const card = target.closest('.gameCard, .gameListItem')

    if (card) {
      // focusing a card/list item or an icon inside a card/list item
      const context = t('controller.hints.options', 'Options')
      if (classes.contains('updateIcon')) {
        return {
          main: t('controller.hints.update_game', 'Update game'),
          context
        }
      }
      if (classes.contains('settingsIcon')) {
        return {
          main: t('controller.hints.game_settings', 'Game settings'),
          context
        }
      }
      const play = t('controller.hints.play_game', 'Play game')
      const install = t('controller.hints.install_game', 'Install game')
      if (classes.contains('playIcon')) return { main: play, context }
      if (classes.contains('downIcon')) return { main: install, context }
      return {
        main: t('controller.hints.game_details', 'Game details'),
        context,
        alt: card.classList.contains('installed') ? play : install
      }
    }
    if (target.closest('.ToggleSwitch')) {
      return { main: t('controller.hints.toggle', 'Toggle') }
    }
    if (target.id === 'search') {
      return {
        main: t(
          'controller.hints.open_virtual_keyboard',
          'Open virtual keyboard'
        )
      }
    }
    if (target.closest('.contextMenu')) {
      return {
        main: select,
        back: t('controller.hints.back', 'Back'),
        context: t('controller.hints.close_options', 'Close options')
      }
    }
    if (classes.contains('hg-button')) {
      return {
        main: select,
        back: t('controller.hints.close_keyboard', 'Close keyboard'),
        context: t('controller.hints.backspace', 'Backspace'),
        alt: t('controller.hints.space', 'Space')
      }
    }
    if (target.closest('.InstallModal__dialog')) {
      return {
        main: select,
        back: t('controller.hints.close_dialog', 'Close dialog')
      }
    }
    if (target.closest('.MuiList-root')) {
      return {
        main: select,
        back: t('controller.hints.close_options', 'Close options')
      }
    }
    return { main: select }
  }

  useEffect(() => {
    const refreshButtons = () => setBoundButtons(readBoundButtons())
    const refreshTabs = () => setHasTablist(hasSwitchableTablist())
    refreshTabs()
    window.addEventListener(GAMEPAD_MAPPING_CHANGED_EVENT, refreshButtons)
    window.addEventListener(GAMEPAD_TABLIST_EVENT, refreshTabs)
    return () => {
      window.removeEventListener(GAMEPAD_MAPPING_CHANGED_EVENT, refreshButtons)
      window.removeEventListener(GAMEPAD_TABLIST_EVENT, refreshTabs)
    }
  }, [])

  useEffect(() => {
    setCanGoBack(history?.state?.idx !== 0)
    if (inWebview) {
      // The actions are forwarded to the page by the gamepad helper, focus
      // changes outside of the page (URL bar, sidebar, ...) do not matter
      setHints({
        main: t('controller.hints.select', 'Select'),
        back: t('controller.hints.exit', 'Exit'),
        context: t('controller.hints.url_bar', 'URL bar'),
        alt: t('controller.hints.search', 'Search')
      })
      return
    }

    const update = (target: EventTarget | null) => {
      setHasTablist(hasSwitchableTablist())
      setHints(target instanceof HTMLElement ? getHintsFor(target) : {})
    }
    const onFocus = ({ target }: FocusEvent) => update(target)
    update(document.querySelector(':focus'))
    window.addEventListener('focus', onFocus, true)
    return () => window.removeEventListener('focus', onFocus, true)
  }, [location, inWebview])

  if (!activeController) return null

  const layoutName = detectGamepadLayout(activeController)
  const showTabHint =
    !inWebview &&
    ['standard', 'nintendo'].includes(layoutName) &&
    hasTablist &&
    (boundButtons.prevTab !== null || boundButtons.nextTab !== null)

  const buttonHints: [number | null, string | undefined][] = [
    [boundButtons.main, hints.main],
    [
      boundButtons.back,
      hints.back || (canGoBack ? t('controller.hints.back', 'Back') : '')
    ],
    [boundButtons.context, hints.context],
    [boundButtons.alt, hints.alt]
  ]
  if (inWebview) {
    buttonHints.push(
      [
        boundButtons.prev,
        t('controller.hints.previous_page', 'Previous page')
      ],
      [boundButtons.next, t('controller.hints.next_page', 'Next page')]
    )
  }

  return (
    <div
      className={`controller-hints ${getLayout(activeController)}${
        inWebview ? ' in-webview' : ''
      }`}
    >
      {buttonHints.map(
        ([button, hint], index) =>
          button !== null && (
            <div className="hint" key={index}>
              <ButtonGlyph index={button} />
              {hint || '–'}
            </div>
          )
      )}
      {showTabHint ? (
        <div className="hint">
          <ButtonGlyph index={boundButtons.prevTab} />
          <ButtonGlyph index={boundButtons.nextTab} />
          {t('controller.hints.switch_tab', 'Switch tab')}
        </div>
      ) : (
        <div className="hint">
          <i className="buttonImage d-pad" />
          <i className="buttonImage left-stick" />
          {inWebview
            ? t('controller.hints.move_focus', 'Move focus')
            : t('controller.hints.move_cursor', 'Move cursor')}
        </div>
      )}
      <div className="hint">
        <i className="buttonImage right-stick" />
        {t('controller.hints.scroll', 'Scroll')}
      </div>
    </div>
  )
}
