import './index.scss'

import { useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert, Button } from 'frontend/components/UI'
import { hasHelp } from 'frontend/hooks/hasHelp'
import { useAwaited } from 'frontend/hooks/useAwaited'
import useSetting from 'frontend/hooks/useSetting'
import ContextProvider from 'frontend/state/ContextProvider'
import { EpicKeyLogin, ItchioKeyLogin } from './KeyLogin'
import SteamLogin from './SteamLogin'
import StoreCard, { type StoreCardProps } from './StoreCard'

export default function Login() {
  const {
    epic,
    gog,
    amazon,
    zoom,
    itchio,
    steam,
    humbleBundle,
    disableGOGAffiliate,
    setDisableGOGAffiliate,
    showDialogModal
  } = useContext(ContextProvider)
  const { t } = useTranslation()

  const [, setEnableGOGAffiliate] = useSetting('enableGOGAffiliate', false)

  const handleActivateGOGAffiliate = () => {
    showDialogModal({
      title: t(
        'login.gog_affiliate.confirm.title',
        'Enable GOG affiliate links?'
      ),
      message: t(
        'login.gog_affiliate.confirm.message',
        'Heroic will use affiliate links when you buy games from GOG, which helps fund development at no extra cost to you. You can turn this off anytime in the advanced settings.'
      ),
      buttons: [
        {
          text: t('box.yes', 'Yes'),
          onClick: () => {
            setEnableGOGAffiliate(true)
            setDisableGOGAffiliate(false)
          }
        },
        { text: t('box.no', 'No') }
      ],
      type: 'MESSAGE'
    })
  }

  hasHelp(
    'login',
    t('help.title.login', 'Login'),
    <p>{t('help.content.login', 'Log in into the different stores.')}</p>
  )

  const [dialog, setDialog] = useState<'epic' | 'itchio' | 'steam' | null>(null)
  const closeDialog = () => setDialog(null)

  const os = useAwaited(window.api.systemInfo.get)?.OS
  const oldMac =
    os?.platform === 'darwin' && parseInt(os.version) < 12 && os.version

  const steamUser = steam.users[0]
  const stores: (StoreCardProps | false)[] = [
    {
      runner: 'gog',
      title: t('login.title_gog', 'GOG'),
      description: t(
        'login.description_gog',
        'Buy and play DRM free games from GOG.com.'
      ),
      isLoggedIn: !!gog.username,
      user: gog.username,
      logout: gog.logout
    },
    {
      runner: 'legendary',
      store: 'epic',
      title: t('login.title_epic', 'Epic Games'),
      description: t(
        'login.description_epic',
        'Buy and play games from the Epic Games Store.'
      ),
      isLoggedIn: !!epic.username,
      user: epic.username,
      logout: epic.logout,
      alternativeLoginAction: () => setDialog('epic')
    },
    steam.enabled && {
      runner: 'steam',
      title: t('login.title_steam', 'Steam'),
      description: t(
        'login.description_steam',
        'Buy and play games from Steam.'
      ),
      isLoggedIn: !!steamUser,
      user: steamUser?.username || 'Unknown',
      logout: () => steam.logoutUser(steamUser.steamId),
      loginAction: () => setDialog('steam')
    },
    {
      runner: 'itchio',
      title: t('login.title_itchio', 'itch.io'),
      description: t(
        'login.description_itchio',
        'Discover and play indie games from itch.io.'
      ),
      isLoggedIn: !!itchio.username,
      user: itchio.username || 'Unknown',
      logout: itchio.logout,
      alternativeLoginAction: () => setDialog('itchio')
    },
    {
      runner: 'nile',
      store: 'amazon',
      title: t('login.title_amazon', 'Amazon Games'),
      description: t(
        'login.description_amazon',
        'Claim and play games with Amazon Prime Gaming.'
      ),
      isLoggedIn: !!amazon.user_id,
      user: amazon.username || 'Unknown',
      logout: amazon.logout
    },
    zoom.enabled && {
      runner: 'zoom',
      title: t('login.title_zoom', 'Zoom Platform'),
      description: t(
        'login.description_zoom',
        'Buy and play DRM free games from Zoom Platform.'
      ),
      isLoggedIn: !!zoom.username,
      user: zoom.username,
      logout: zoom.logout
    },
    {
      runner: 'humble-bundle',
      title: t('login.title_humble_bundle', 'Humble Bundle'),
      description: t(
        'login.description_humble_bundle',
        'Play games from your Humble Bundle library.'
      ),
      isLoggedIn: !!humbleBundle.email,
      user: humbleBundle.email,
      logout: humbleBundle.logout
    }
  ]

  return (
    <div className="storesPage">
      {dialog === 'epic' && <EpicKeyLogin onClose={closeDialog} />}
      {dialog === 'itchio' && <ItchioKeyLogin onClose={closeDialog} />}
      {dialog === 'steam' && <SteamLogin onClose={closeDialog} />}

      <header className="storesPage__hero">
        <h1 className="storesPage__title">{t('stores', 'Stores')}</h1>
        <p className="storesPage__subtitle">
          {t(
            'login.message',
            'Log in to any store where you have an active account to see all your games in your Library. You can be logged in to all of them at the same time.'
          )}
        </p>
      </header>

      {oldMac && (
        <p className="disabledMessage">
          {t(
            'login.old-mac',
            'Your macOS version is {{version}}. macOS 12 or newer is required to log in.',
            { version: oldMac }
          )}
        </p>
      )}

      {disableGOGAffiliate && (
        <Alert
          variant="info"
          className="storesPage__notice"
          actions={
            <Button
              variant="link"
              size="sm"
              onClick={handleActivateGOGAffiliate}
            >
              {t('login.gog_affiliate.activate', 'Activate now')}
            </Button>
          }
        >
          {t(
            'login.gog_support',
            'Enable GOG affiliate links to help support Heroic.'
          )}
        </Alert>
      )}

      <div className="storeCardGrid">
        {stores.map(
          (store) =>
            store && (
              <StoreCard key={store.runner} {...store} disabled={!!oldMac} />
            )
        )}
      </div>
    </div>
  )
}
