import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import SvgButton from '../SvgButton'
import Icon from '../Icon'
import { Minus, Square, X } from 'lucide-react'
import './index.scss'

function RestoreWindow() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M 7.5,8.25 V 6 A 2.25,2.25 0 0 1 9.75,3.75 H 18 A 2.25,2.25 0 0 1 20.25,6 v 8.25 A 2.25,2.25 0 0 1 18,16.5 H 15.75 M 7.5,8.25 H 6 A 2.25,2.25 0 0 0 3.75,10.5 V 18 A 2.25,2.25 0 0 0 6,20.25 h 7.5 A 2.25,2.25 0 0 0 15.75,18 V 16.5 M 7.5,8.25 h 6 a 2.25,2.25 0 0 1 2.25,2.25 v 6" />
    </svg>
  )
}

export default function WindowControls() {
  const [maximized, setMaximized] = useState<boolean>()
  const { t } = useTranslation()

  useEffect(() => {
    // get initial window state since app might start maximized
    window.api.isMaximized().then((val) => setMaximized(val))
  }, [])
  // need to subscribe to maximized/unmaximized events to update our state
  // since double clicking on draggable areas will also maximize/unmaximize the window
  useEffect(() => window.api.handleMaximized(() => setMaximized(true)), [])
  useEffect(() => window.api.handleUnmaximized(() => setMaximized(false)), [])

  const handleMinimize = () => window.api.minimizeWindow()

  const handleMaximize = () =>
    maximized ? window.api.unmaximizeWindow() : window.api.maximizeWindow()

  const handleClose = () => window.api.closeWindow()

  return (
    <div className="windowControls">
      <SvgButton
        className="minimize"
        title={t('window.minimize', 'Minimize window')}
        onClick={handleMinimize}
      >
        <Icon glyph={Minus} size="lg" />
      </SvgButton>
      <SvgButton
        className="maximize"
        title={
          maximized
            ? t('window.restore', 'Restore window')
            : t('window.maximize', 'Maximize window')
        }
        onClick={handleMaximize}
      >
        {maximized ? <RestoreWindow /> : <Icon glyph={Square} size="md" />}
      </SvgButton>
      <SvgButton
        className="close"
        title={t('window.close', 'Close')}
        onClick={handleClose}
      >
        <Icon glyph={X} size="lg" />
      </SvgButton>
    </div>
  )
}
