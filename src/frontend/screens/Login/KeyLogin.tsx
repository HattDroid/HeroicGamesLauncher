import { ReactNode, useContext, useEffect, useState } from 'react'
import {
  ClipboardPaste,
  Globe,
  Info,
  Link as LinkIcon,
  RefreshCw,
  X
} from 'lucide-react'
import { Paper, Stack, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import { Button, Icon } from 'frontend/components/UI'
import { loginPage, sidInfoPage } from 'frontend/helpers'
import ContextProvider from 'frontend/state/ContextProvider'

export function LoginModal({
  onClose,
  className = '',
  children
}: {
  onClose: () => void
  className?: string
  children: ReactNode
}) {
  const { t } = useTranslation('login')

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="SIDLoginModal" role="dialog" aria-modal="true">
      <span className="backdrop" onClick={onClose}></span>
      <div className={`sid-modal ${className}`}>
        <button
          className="sid-modal__close"
          onClick={onClose}
          aria-label={t('button.close', 'Close')}
          type="button"
        >
          <Icon glyph={X} size="sm" />
        </button>
        {children}
      </div>
    </div>
  )
}

interface KeyLoginProps {
  onClose: () => void
  url: string
  openUrl: () => void
  minLength: number
  placeholder: string
  pasteLabel: string
  errorLabel: string
  // Resolves to 'done' when it worked
  login: (key: string) => Promise<string>
  // The steps, given the box with the link
  children: (link: ReactNode) => ReactNode
}

// Logs in with a code or key copied from the store's website
function KeyLogin({
  onClose,
  url,
  openUrl,
  minLength,
  placeholder,
  pasteLabel,
  errorLabel,
  login,
  children
}: KeyLoginProps) {
  const { t } = useTranslation('login')
  const [input, setInput] = useState('')
  const [status, setStatus] = useState<'loading' | 'error' | ''>('')
  const [linkCopied, setLinkCopied] = useState(false)
  const isTooShort = (key: string) => key.trim().length < minLength

  const handleLogin = async (key: string) => {
    if (!isTooShort(key)) {
      setStatus('loading')
      if ((await login(key.trim())) === 'done') return onClose()
    }
    setStatus('error')
    setTimeout(() => setStatus(''), 2500)
  }

  const paste = async () => {
    const text = await window.api.clipboardReadText()
    setInput(text)
    return text
  }

  return (
    <LoginModal onClose={onClose}>
      <div className="loginInstructions">
        <strong>{t('welcome', 'Welcome!')}</strong>
        {children(
          <Paper variant="outlined" className="login-link">
            <Typography variant="subtitle1" paddingLeft={2}>
              {url}
            </Typography>
            <Stack direction="row" spacing={1}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.api.clipboardWriteText(url)
                  setLinkCopied(true)
                }}
                icon={<Icon glyph={LinkIcon} size="sm" />}
              >
                {linkCopied ? t('button.copied') : t('button.copy')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={openUrl}
                icon={<Icon glyph={Globe} size="sm" />}
              >
                {t('button.open')}
              </Button>
            </Stack>
          </Paper>
        )}
      </div>
      <div className="sid-input-wrapper">
        <input
          type="password"
          className="sid-input"
          value={input}
          onAuxClick={() => void paste()}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleLogin(input)
          }}
          placeholder={placeholder}
          autoFocus
          disabled={status === 'loading'}
        />
        <button
          type="button"
          className="sid-input-action"
          onClick={() => void paste().then(handleLogin)}
          disabled={status === 'loading'}
          aria-label={pasteLabel}
          title={pasteLabel}
        >
          <Icon glyph={ClipboardPaste} size="sm" />
        </button>
      </div>
      {status === 'loading' && (
        <p className="message">
          <Icon glyph={RefreshCw} className="lucide-spin" />{' '}
        </p>
      )}
      <Button
        variant="primary"
        onClick={() => void handleLogin(input)}
        disabled={!!status || isTooShort(input)}
      >
        {status === 'loading'
          ? t('button.loading', 'Loading')
          : status
            ? errorLabel
            : t('button.login', 'Login')}
      </Button>
    </LoginModal>
  )
}

export function EpicKeyLogin({ onClose }: { onClose: () => void }) {
  const { epic } = useContext(ContextProvider)
  const { t } = useTranslation('login')

  return (
    <KeyLogin
      onClose={onClose}
      url="https://legendary.gl/epiclogin"
      openUrl={() => loginPage()}
      minLength={30}
      placeholder={t('sid.placeholder', 'Paste SID code here')}
      pasteLabel={t('sid.paste_and_login', 'Paste from clipboard and log in')}
      errorLabel={t('button.error', 'Error, try a different Code')}
      login={async (sid) => {
        const result = await epic.login(sid)
        if (result === 'done') await window.api.getUserInfo()
        return result
      }}
    >
      {(link) => (
        <>
          <p>
            {t(
              'message.part1',
              'In order for you to be able to log in and install your games, we first need you to follow the steps below:'
            )}
          </p>
          <ol>
            <li>
              {`${t('message.part2')} `}
              <span onClick={() => loginPage()} className="epicLink">
                {t('message.part3')}
              </span>
              {`${t('message.part4')} `}
              <span onClick={() => sidInfoPage()} className="sid">
                {t('message.part5')}
                <Info style={{ marginLeft: '4px' }} />
              </span>
              {link}
            </li>
            <li>
              {`${t('message.part6')} `}
              <span onClick={() => sidInfoPage()} className="sid">
                {t('message.part7')}
              </span>
              {` ${t('message.part8')}`}
            </li>
          </ol>
        </>
      )}
    </KeyLogin>
  )
}

export function ItchioKeyLogin({ onClose }: { onClose: () => void }) {
  const { itchio } = useContext(ContextProvider)
  const { t } = useTranslation('login')
  const [url, setUrl] = useState('https://itch.io/user/settings/api-keys')

  useEffect(() => {
    void itchio.getLoginData().then(({ apiKeysUrl }) => {
      if (apiKeysUrl) setUrl(apiKeysUrl)
    })
  }, [])

  return (
    <KeyLogin
      onClose={onClose}
      url={url}
      openUrl={() => window.api.openExternalUrl(url)}
      minLength={20}
      placeholder={t('itchio.api_key_placeholder', 'Paste your API key')}
      pasteLabel={t(
        'itchio.paste_and_login',
        'Paste from clipboard and log in'
      )}
      errorLabel={t('button.itchio_error', 'Error, try a different API key')}
      login={(apiKey) => itchio.login({ apiKey })}
    >
      {(link) => (
        <>
          <p>
            {t(
              'itchio.instructions',
              "If the regular itch.io login doesn't work, you can connect with a personal API key instead. Visit your itch.io API keys page, generate a key, and paste it below."
            )}
          </p>
          {link}
        </>
      )}
    </KeyLogin>
  )
}
