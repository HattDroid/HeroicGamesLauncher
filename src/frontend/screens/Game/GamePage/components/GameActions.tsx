import { Settings, EllipsisVertical, Heart, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { GameInfo } from 'common/types'
import { Button, Icon, Tooltip } from 'frontend/components/UI'
import useGlobalState from 'frontend/state/GlobalStateV2'
import { useContext, useEffect, useRef, useState, useMemo } from 'react'
import GameContext from '../../GameContext'
import GameSubMenu from '../../GameSubMenu'
import { Modal, ModalContent, ModalHeader } from 'frontend/components/UI/Modal'
import GameRequirements from '../../GameRequirements'
import GameChangeLog from '../../GameChangeLog'
import ModifyInstallModal from 'frontend/screens/Game/ModifyInstallModal'
import {
  SIDELOAD_PRESETS,
  getSideloadPreset,
  getSideloadPresetAppName
} from 'common/sideload_presets'
import ContextProvider from 'frontend/state/ContextProvider'
import MainButton from './MainButton'
import { CloudSyncStatus } from 'frontend/components/UI/CloudSyncStatus'
import ScanGamesButton from './ScanGames'

interface SettingsButtonProps {
  gameInfo: GameInfo
}

const SettingsButton = ({ gameInfo }: SettingsButtonProps) => {
  const { t } = useTranslation()
  const { openGameSettingsModal } = useGlobalState.keys('openGameSettingsModal')

  if (!gameInfo.is_installed) {
    return null
  }

  const label = t('game.settings', 'Game settings')

  return (
    <Tooltip content={label}>
      <Button
        variant="ghost"
        className="settings-icon settingsIcon"
        aria-label={label}
        onClick={() => openGameSettingsModal(gameInfo)}
        icon={<Icon glyph={Settings} size="lg" />}
      />
    </Tooltip>
  )
}

interface DotsMenuProps {
  gameInfo: GameInfo
  handleUpdate: () => void
}

const DotsMenu = ({ gameInfo, handleUpdate }: DotsMenuProps) => {
  const { t } = useTranslation('gamepage')
  const { appName, gameExtraInfo, gameInstallInfo, is } =
    useContext(GameContext)
  const [showRequirements, setShowRequirements] = useState(false)
  const [showChangelog, setShowChangelog] = useState(false)
  const [showModifyInstallModal, setShowModifyInstallModal] = useState(false)
  const [showMenu, setShowMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showMenu) return

    const handlePointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setShowMenu(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowMenu(false)
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [showMenu])

  const { is_installed, title } = gameInfo

  const hasRequirements = (gameExtraInfo?.reqs || []).length > 0

  return (
    <>
      <div ref={menuRef} className={`game-actions ${showMenu ? 'open' : ''}`}>
        <Tooltip content={t('submenu.options', 'Options')}>
          <Button
            variant="ghost"
            className="toggle"
            aria-label={t('submenu.options', 'Options')}
            aria-haspopup="menu"
            aria-expanded={showMenu}
            onClick={() => setShowMenu((open) => !open)}
            icon={<Icon glyph={EllipsisVertical} size="lg" />}
          />
        </Tooltip>

        <div className="gameToolsWrapper" onClick={() => setShowMenu(false)}>
          <GameSubMenu
            appName={appName}
            isInstalled={is_installed}
            title={title}
            storeUrl={
              gameExtraInfo?.storeUrl ||
              ('store_url' in gameInfo && gameInfo.store_url !== undefined
                ? gameInfo.store_url
                : '')
            }
            changelog={gameExtraInfo?.changelog}
            runner={gameInfo.runner}
            handleUpdate={handleUpdate}
            handleChangeLog={() => setShowChangelog(true)}
            disableUpdate={is.installing || is.updating}
            onShowRequirements={
              hasRequirements ? () => setShowRequirements(true) : undefined
            }
            onShowModifyInstall={() => setShowModifyInstallModal(true)}
            gameInfo={gameInfo}
          />
        </div>
      </div>

      {showRequirements && (
        <Modal showCloseButton onClose={() => setShowRequirements(false)}>
          <ModalHeader>{t('game.requirements', 'Requirements')}</ModalHeader>
          <ModalContent>
            <GameRequirements reqs={gameExtraInfo?.reqs} />
          </ModalContent>
        </Modal>
      )}

      {showModifyInstallModal && (
        <ModifyInstallModal
          gameInfo={gameInfo}
          gameInstallInfo={gameInstallInfo}
          onClose={() => setShowModifyInstallModal(false)}
        />
      )}

      {gameExtraInfo?.changelog && showChangelog && (
        <GameChangeLog
          title={gameInfo.overrides?.title || gameInfo.title}
          changelog={gameExtraInfo.changelog}
          backdropClick={() => {
            setShowChangelog(false)
          }}
        />
      )}
    </>
  )
}

interface GameActionsProps {
  gameInfo: GameInfo
  handlePlay: (gameInfo: GameInfo) => Promise<void>
  handleInstall: (
    is_installed: boolean
  ) => Promise<void | { status: 'done' | 'error' | 'abort' }>
  handleUpdate: () => void
  hasUpdate: boolean
  hideMainButton?: boolean
}

const GameActions = ({
  gameInfo,
  handlePlay,
  handleInstall,
  handleUpdate,
  hasUpdate,
  hideMainButton = false
}: GameActionsProps) => {
  const { t } = useTranslation('gamepage')
  const { favouriteGames, platform } = useContext(ContextProvider)
  const { appName } = useContext(GameContext)

  const title = gameInfo.overrides?.title || gameInfo.title

  const isFavourite = useMemo(
    () => !!favouriteGames.list.find((game) => game.appName === appName),
    [favouriteGames, appName]
  )

  const isBrowserGame = gameInfo.install.platform === 'Browser'
  const preset =
    (gameInfo.presetId ? getSideloadPreset(gameInfo.presetId) : undefined) ??
    SIDELOAD_PRESETS.find(
      (candidate) =>
        candidate.kind === 'launcher' &&
        getSideloadPresetAppName(candidate) === gameInfo.app_name
    )
  const showScanGames =
    gameInfo.runner === 'sideload' &&
    preset?.kind === 'launcher' &&
    platform !== 'win32'

  return (
    <div className="gameActions">
      {!hideMainButton && (
        <MainButton
          gameInfo={gameInfo}
          handlePlay={handlePlay}
          handleInstall={handleInstall}
        />
      )}

      <DotsMenu gameInfo={gameInfo} handleUpdate={handleUpdate} />

      {showScanGames && preset && (
        <ScanGamesButton presetId={preset.id} launcherTitle={preset.title} />
      )}

      {!isBrowserGame && <SettingsButton gameInfo={gameInfo} />}

      <Tooltip
        content={
          isFavourite
            ? t('button.unfavourite', 'Remove from Favourites')
            : t('button.favourite', 'Add to Favourites')
        }
        asChild
      >
        <Button
          variant="ghost"
          className="gameActions__favourite"
          aria-label={
            isFavourite
              ? t('button.unfavourite', 'Remove from Favourites')
              : t('button.favourite', 'Add to Favourites')
          }
          aria-pressed={isFavourite}
          onClick={() =>
            isFavourite
              ? favouriteGames.remove(appName)
              : favouriteGames.add(appName, title)
          }
          icon={
            <Icon
              glyph={Heart}
              size="lg"
              fill={isFavourite ? 'currentColor' : 'none'}
            />
          }
        />
      </Tooltip>

      {hasUpdate && (
        <Tooltip
          content={t('status.hasUpdates', 'New Version Available!')}
          asChild
        >
          <Button
            variant="ghost"
            className="gameActions__update"
            aria-label={t('status.hasUpdates', 'New Version Available!')}
            onClick={handleUpdate}
            icon={<Icon glyph={RefreshCw} size="lg" />}
          />
        </Tooltip>
      )}

      <CloudSyncStatus gameInfo={gameInfo} className="gamePageCloudSync" />
    </div>
  )
}

export default GameActions
