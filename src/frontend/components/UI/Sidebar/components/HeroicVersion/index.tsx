import React, {
  lazy,
  Suspense,
  useContext,
  useEffect,
  useState
} from 'react'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import TourButton from 'frontend/components/Tour/TourButton'
import { SIDEBAR_TOUR_ID } from '../SidebarTour'
import './index.scss'

const ChangelogModal = lazy(() =>
  import('../../../ChangelogModal').then((module) => ({
    default: module.ChangelogModal
  }))
)

const storage = window.localStorage
const lastVersion = storage.getItem('last_version')?.replaceAll('"', '')

export default React.memo(function HeroicVersion() {
  const { t } = useTranslation()
  const [heroicVersion, setHeroicVersion] = useState('')
  const [showChangelogModal, setShowChangelogModal] = useState(true)
  const [showChangelogModalOnClick, setShowChangelogModalOnClick] =
    useState(false)

  const { hideChangelogsOnStartup, lastChangelogShown, setLastChangelogShown } =
    useContext(ContextProvider)

  useEffect(() => {
    void window.api.getHeroicVersion().then((version) => {
      if (version !== lastVersion) {
        window.api.logInfo('Updated to a new version, cleaaning up the cache.')
        window.api.clearCache(false, true)
      }
      storage.setItem('last_version', JSON.stringify(version))
      setHeroicVersion(version)
    })
  }, [])

  return (
    <div className="heroicVersionContainer" data-tour="sidebar-version">
      {((showChangelogModal &&
        !hideChangelogsOnStartup &&
        heroicVersion !== lastChangelogShown) ||
        showChangelogModalOnClick) && (
        <Suspense fallback={null}>
          <ChangelogModal
            dimissVersionCheck
            onClose={() => {
              setShowChangelogModal(false)
              setShowChangelogModalOnClick(false)
              setLastChangelogShown(heroicVersion)
            }}
          />
        </Suspense>
      )}
      <div className="heroicVersionWrapper">
        <span
          className="heroicVersion"
          role="link"
          tabIndex={0}
          title={t(
            'info.heroic.click-to-see-changelog',
            'Click to see changelog'
          )}
          onClick={() => setShowChangelogModalOnClick((current) => !current)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              setShowChangelogModalOnClick((current) => !current)
            }
          }}
        >
          <span className="heroicVersion__title">
            <span>{t('info.heroic.version', 'Heroic version')}: </span>
          </span>
          <strong>{heroicVersion}</strong>
        </span>
        <TourButton tourId={SIDEBAR_TOUR_ID} className="sidebar-tour-button" />
      </div>
    </div>
  )
})
