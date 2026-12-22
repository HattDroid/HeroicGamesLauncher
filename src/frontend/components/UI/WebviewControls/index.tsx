import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Gamepad2,
  House,
  RotateCw
} from 'lucide-react'
import cx from 'classnames'
import { SyntheticEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import SvgButton from '../SvgButton'
import Icon from '../Icon'
import './index.css'

interface WebviewControlsProps {
  webview: Electron.WebviewTag | null
  initURL: string
  openInBrowser: boolean
  showInputToggle?: boolean
  gameInputMode?: boolean
  onToggleInput?: () => void
}

function removeSelection(event: SyntheticEvent<unknown>) {
  const selection = window.getSelection()
  if (
    selection &&
    selection.anchorNode &&
    selection.anchorNode.contains(event.target as Node)
  ) {
    selection.removeAllRanges()
  }
}

export default function WebviewControls({
  webview,
  initURL,
  openInBrowser,
  showInputToggle = false,
  gameInputMode = false,
  onToggleInput
}: WebviewControlsProps) {
  const [url, setUrl] = useState(initURL)
  const { t } = useTranslation()
  const [canGoBack, setCanGoBack] = useState(false)
  const [canGoForward, setCanGoForward] = useState(false)

  useEffect(() => {
    if (!webview) return
    const onNavigate = () => {
      setUrl(webview.getURL())
      setCanGoBack(webview.canGoBack())
      setCanGoForward(webview.canGoForward())
    }
    webview.addEventListener('did-navigate-in-page', onNavigate)
    webview.addEventListener('did-navigate', onNavigate)
    return () => {
      webview.removeEventListener('did-navigate-in-page', onNavigate)
      webview.removeEventListener('did-navigate', onNavigate)
    }
  }, [webview])

  const buttons = [
    {
      label: t('webview.controls.back'),
      glyph: ArrowLeft,
      onClick: () => (canGoBack ? webview?.goBack() : history.back())
    },
    {
      label: t('webview.controls.forward'),
      glyph: ArrowRight,
      onClick: () => webview?.goForward(),
      disabled: !canGoForward
    },
    { label: t('webview.controls.reload'), glyph: RotateCw, onClick: () => webview?.reload() },
    {
      label: t('webview.controls.home'),
      glyph: House,
      onClick: () => void webview?.loadURL(initURL).catch(console.error)
    }
  ]

  return (
    <div className="WebviewControls">
      <div className="WebviewControls__icons">
        {buttons.map(({ label, glyph, onClick, disabled }) => (
          <SvgButton
            key={label}
            className="WebviewControls__icon"
            title={label}
            onClick={onClick}
            disabled={disabled}
          >
            <Icon glyph={glyph} size="md" />
          </SvgButton>
        ))}
      </div>
      <span className="WebviewControls__url">
        {url && (
          <input
            className={cx('WebviewControls__urlInput', {
              ['WebviewControls__urlInput--warning']:
                !url.startsWith('https://')
            })}
            type="text"
            readOnly={true}
            value={url}
            onBlur={removeSelection}
          />
        )}
      </span>
      <div className="WebviewControls__icons">
        {showInputToggle && onToggleInput && (
          <SvgButton
            className={cx('WebviewControls__icon', {
              'WebviewControls__icon--active': gameInputMode
            })}
            title={
              gameInputMode
                ? t(
                    'webview.controls.disableGameInput',
                    'Disable game input and return to Heroic navigation'
                  )
                : t(
                    'webview.controls.enableGameInput',
                    'Enable keyboard and controller input for the page'
                  )
            }
            onClick={onToggleInput}
          >
            <Icon glyph={Gamepad2} size="md" />
          </SvgButton>
        )}
        <SvgButton
          className="WebviewControls__icon"
          title={t('webview.controls.openInBrowser')}
          disabled={!openInBrowser || !url}
          onClick={() => window.api.openWebviewPage(url)}
        >
          <Icon glyph={ExternalLink} size="md" />
        </SvgButton>
      </div>
    </div>
  )
}
