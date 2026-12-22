import './index.css'

import { useContext, useEffect, useState } from 'react'

import { GameInfo, MoveUnify, Runner, supportsCapability } from 'common/types'

import { createNewWindow } from 'frontend/helpers'
import { repair } from 'frontend/helpers/library'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import { NavLink } from 'react-router-dom'

import { CircularProgress, SvgIcon } from '@mui/material'
import UninstallModal from 'frontend/components/UI/UninstallModal'
import SteamMoveModal from './SteamMoveModal'
import { steamCompatdataPrefix } from 'common/steamPrefix'
import GameContext from '../GameContext'
import { openInstallGameModal } from 'frontend/state/InstallGameModal'
import useGlobalState from 'frontend/state/GlobalStateV2'
import EditGameDialog from 'frontend/components/UI/EditGameDialog'

import {
  ArrowUpCircle,
  CircleCheck,
  ExternalLink,
  FileSearch,
  FolderOpen,
  HardDriveDownload,
  Info,
  List,
  MonitorX,
  Pencil,
  PictureInPicture,
  ShoppingCart,
  Trash2,
  Wine
} from 'lucide-react'
import { Icon, MenuItem } from 'frontend/components/UI'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faLinux, faSteam } from '@fortawesome/free-brands-svg-icons'

interface Props {
  appName: string
  isInstalled: boolean
  title: string
  storeUrl: string
  changelog?: string
  runner: Runner
  handleUpdate: () => void
  handleChangeLog: () => void
  disableUpdate: boolean
  onShowRequirements?: () => void
  onShowModifyInstall?: () => void
  gameInfo: GameInfo
}

const EOS_OVERLAY = '98bc04bc842e4906993fd6d6644ffb8d'

export default function GamesSubmenu({
  appName,
  isInstalled,
  title,
  storeUrl,
  changelog,
  runner,
  handleUpdate,
  handleChangeLog,
  disableUpdate,
  onShowRequirements,
  onShowModifyInstall,
  gameInfo
}: Props) {
  const { refresh, platform, libraryStatus, showDialogModal } =
    useContext(ContextProvider)
  const { openGameCategoriesModal } = useGlobalState.keys(
    'openGameCategoriesModal'
  )
  const { is, gameSettings } = useContext(GameContext)
  const isWin = platform === 'win32'
  const isLinux = platform === 'linux'

  const [steamRefresh, setSteamRefresh] = useState<boolean>(false)
  const [addedToSteam, setAddedToSteam] = useState<boolean>(false)
  const [hasShortcuts, setHasShortcuts] = useState(false)
  const [eosOverlayEnabled, setEosOverlayEnabled] = useState<boolean>(false)
  const [eosOverlayRefresh, setEosOverlayRefresh] = useState<boolean>(false)
  const [showUninstallModal, setShowUninstallModal] = useState(false)
  const [showSteamMoveModal, setShowSteamMoveModal] = useState(false)
  const [protonDBurl, setProtonDBurl] = useState(
    `https://www.protondb.com/search?q=${title}`
  )
  const { t } = useTranslation('gamepage')
  const isSideloaded = runner === 'sideload'
  const isThirdPartyManaged = !!gameInfo.thirdPartyManagedApp
  const canUpdate = supportsCapability(runner, 'update')
  const canRepair = supportsCapability(runner, 'repair')

  const notManaged = !isSideloaded && !isThirdPartyManaged

  const confirm = (title: string, message: string, onClick: () => void) =>
    showDialogModal({
      showDialog: true,
      title,
      message,
      buttons: [{ text: t('box.yes'), onClick }, { text: t('box.no') }]
    })

  const pickFolder = async (title: string) => {
    const { defaultInstallPath } = await window.api.requestAppSettings()
    return window.api.openDialog({
      buttonLabel: t('box.choose'),
      properties: ['openDirectory'],
      title,
      defaultPath: defaultInstallPath
    })
  }

  async function moveSteamGame(path: string, unify?: MoveUnify) {
    const outcome = await window.api.moveInstall({
      appName,
      path,
      runner,
      // Required by the modal; only restarts a running Steam.
      restartSteam: true,
      unify
    })
    if (outcome?.warnings?.length) {
      showDialogModal({
        showDialog: true,
        title: t('box.warning.title', 'Warning'),
        message: (
          <div className="steamMoveMessage">
            {outcome.warnings.join('\n\n')}
          </div>
        ),
        buttons: [{ text: t('box.ok', 'OK') }]
      })
      return
    }
    if (!outcome?.duplicate) return
    // Installed in both libraries: offer to keep the destination's copy.
    showDialogModal({
      showDialog: true,
      title: t('box.move.steam-duplicate.title', 'Game already installed'),
      message: (
        <div className="steamMoveMessage">
          {t(
            'box.move.steam-duplicate.message',
            '{{game}} is already installed in the destination library:\n{{destination}}\n\nWhich copy do you want to keep? The other one is deleted.',
            { game: title, destination: path }
          )}
        </div>
      ),
      buttons: [
        {
          text: t(
            'box.move.steam-duplicate.keep-destination',
            'Keep destination copy'
          ),
          onClick: () => void moveSteamGame(path, 'destination')
        },
        {
          text: t('box.move.steam-duplicate.keep-source', 'Keep current copy'),
          onClick: () => void moveSteamGame(path, 'source')
        },
        { text: t('box.cancel', { ns: 'translation', defaultValue: 'Cancel' }) }
      ]
    })
  }

  function handleMoveInstall() {
    if (runner === 'steam') {
      setShowSteamMoveModal(true)
      return
    }
    confirm(t('box.move.title'), t('box.move.message'), async () => {
      const path = await pickFolder(t('box.move.path'))
      if (path) await window.api.moveInstall({ appName, path, runner })
    })
  }

  const handleChangeInstall = () =>
    confirm(t('box.change.title'), t('box.change.message'), async () => {
      const path = await pickFolder(t('box.change.path'))
      if (!path) return
      await window.api.changeInstallPath({ appName, path, runner })
      await refresh(runner)
    })

  const handleRepair = () =>
    confirm(t('box.repair.title'), t('box.repair.message'), () =>
      repair(appName, runner)
    )

  function handleShortcuts() {
    if (hasShortcuts) window.api.removeShortcut(appName, runner)
    else window.api.addShortcut(appName, runner, true)
    setHasShortcuts(!hasShortcuts)
  }

  function handleEdit() {
    if (isSideloaded) {
      openInstallGameModal({ appName, runner, gameInfo })
      return
    }

    showDialogModal({
      showDialog: true,
      title: t('edit-game.title', 'Edit Game'),
      message: (
        <EditGameDialog
          gameInfo={gameInfo}
          backdropClick={() => showDialogModal({ showDialog: false })}
        />
      )
    })
  }

  async function handleEosOverlay() {
    setEosOverlayRefresh(true)
    if (eosOverlayEnabled) {
      await window.api.disableEosOverlay(appName)
      setEosOverlayEnabled(false)
    } else {
      let result = await window.api.enableEosOverlay(appName)
      if (result.installNow) {
        await window.api.installEosOverlay()
        result = await window.api.enableEosOverlay(appName)
      }
      setEosOverlayEnabled(result.wasEnabled)
    }
    setEosOverlayRefresh(false)
  }

  async function handleAddToSteam() {
    setSteamRefresh(true)
    setAddedToSteam(
      addedToSteam
        ? !(await window.api.removeFromSteam(appName, runner))
        : await window.api.addToSteam(appName, runner)
    )
    setSteamRefresh(false)
  }

  useEffect(() => {
    void window.api.isAddedToSteam(appName, runner).then(setAddedToSteam)
    if (!isInstalled) return

    void window.api.shortcutsExists(appName, runner).then(setHasShortcuts)

    // only unix specific
    if (!isWin && runner === 'legendary') {
      setEosOverlayRefresh(
        libraryStatus.some(
          (game) =>
            game.appName === EOS_OVERLAY && game.status === 'installing'
        )
      )
      void window.api.isEosOverlayEnabled(appName).then(setEosOverlayEnabled)
    }
  }, [isInstalled])

  useEffect(() => {
    // Get steam id and set direct proton db link
    window.api.getWikiGameInfo(title, appName, runner).then((info) => {
      const steamID = info?.pcgamingwiki?.steamID ?? info?.gamesdb?.steamID
      if (steamID) {
        setProtonDBurl(`https://www.protondb.com/app/${steamID}`)
      }
    })
  }, [title, appName])

  const refreshCircle = <CircularProgress className="MenuItem__spinner" />

  const showModifyItem =
    !!onShowModifyInstall &&
    ['legendary', 'gog', 'steam'].includes(runner) &&
    isInstalled &&
    !isThirdPartyManaged

  const hasWine =
    isInstalled &&
    !is.win &&
    !is.native &&
    gameSettings?.wineVersion.type !== 'crossover'

  const open = (path?: string) => {
    if (path) window.api.openFolder(path)
  }
  const { install_path } = gameInfo.install
  const onBrowseFiles = () => open(install_path || gameInfo.folder_name)
  const onBrowsePrefix = () =>
    open(
      runner === 'steam'
        ? gameSettings?.steamPrefix || steamCompatdataPrefix(install_path, appName)
        : gameSettings?.winePrefix
    )

  return (
    <>
      <div className="gameTools subMenuContainer">
        {showUninstallModal && (
          <UninstallModal
            appName={appName}
            runner={runner}
            onClose={() => setShowUninstallModal(false)}
            isDlc={false}
          />
        )}
        {showSteamMoveModal && (
          <SteamMoveModal
            installPath={gameInfo.install.install_path}
            onMove={(destination) => void moveSteamGame(destination)}
            onClose={() => setShowSteamMoveModal(false)}
          />
        )}
        <div className="submenu">
          {isInstalled && (
            <>
              <MenuItem glyph={Pencil} onClick={handleEdit}>
                {isSideloaded
                  ? t('button.sideload.edit', 'Edit app/game')
                  : t('button.edit-game', 'Edit game')}
              </MenuItem>
              <MenuItem glyph={ExternalLink} onClick={handleShortcuts}>
                {hasShortcuts
                  ? t('submenu.removeShortcut', 'Remove shortcuts')
                  : t('submenu.addShortcut', 'Add shortcut')}
              </MenuItem>
              <MenuItem
                glyph={Trash2}
                onClick={() => setShowUninstallModal(true)}
                disabled={is.playing}
              >
                {t('button.uninstall', 'Uninstall')}
              </MenuItem>
              {canUpdate && notManaged && (
                <MenuItem
                  glyph={ArrowUpCircle}
                  onClick={handleUpdate}
                  disabled={disableUpdate}
                >
                  {t('button.force_update', 'Force update if available')}
                </MenuItem>
              )}
              {notManaged && (
                <MenuItem
                  glyph={HardDriveDownload}
                  onClick={handleMoveInstall}
                >
                  {t('submenu.move', 'Move game')}
                </MenuItem>
              )}
              {notManaged && (
                <MenuItem
                  glyph={FileSearch}
                  onClick={handleChangeInstall}
                >
                  {t('submenu.change', 'Change install path')}
                </MenuItem>
              )}
              {canRepair && notManaged && (
                <MenuItem
                  glyph={CircleCheck}
                  onClick={handleRepair}
                >
                  {t('submenu.verify', 'Verify and repair')}
                </MenuItem>
              )}
              {isLinux &&
                runner === 'legendary' &&
                (eosOverlayRefresh ? (
                  refreshCircle
                ) : (
                  <MenuItem glyph={PictureInPicture} onClick={handleEosOverlay}>
                    {eosOverlayEnabled
                      ? t('submenu.disableEosOverlay', 'Disable EOS overlay')
                      : t('submenu.enableEosOverlay', 'Enable EOS overlay')}
                  </MenuItem>
                ))}
            </>
          )}
          {/* Steam games already live in Steam */}
          {runner !== 'steam' &&
            (steamRefresh ? (
              refreshCircle
            ) : (
              <MenuItem
                icon={
                  <SvgIcon>
                    <FontAwesomeIcon icon={faSteam} />
                  </SvgIcon>
                }
                onClick={handleAddToSteam}
              >
                {addedToSteam
                  ? t('submenu.removeFromSteam', 'Remove from Steam')
                  : t('submenu.addToSteam', 'Add to Steam')}
              </MenuItem>
            ))}
          <MenuItem
            glyph={List}
            onClick={() => openGameCategoriesModal(gameInfo)}
          >
            {t('submenu.categories', 'Categories')}
          </MenuItem>
          {!isSideloaded && storeUrl && (
            <NavLink
              className="MenuItem MenuItem--default"
              to={`/store-page?store-url=${storeUrl}`}
            >
              <span className="MenuItem__icon">
                <Icon glyph={ShoppingCart} size="md" />
              </span>
              <span className="MenuItem__label">{t('submenu.store')}</span>
            </NavLink>
          )}
          {!isSideloaded && !!changelog?.length && (
            <MenuItem glyph={Info} onClick={handleChangeLog}>
              {t('button.changelog', 'Show changelog')}
            </MenuItem>
          )}
          {!isSideloaded && isLinux && (
            <MenuItem
              icon={
                <SvgIcon>
                  <FontAwesomeIcon icon={faLinux} />
                </SvgIcon>
              }
              onClick={() => createNewWindow(protonDBurl)}
            >
              {t('submenu.protondb', 'Check compatibility')}
            </MenuItem>
          )}
          {onShowRequirements && (
            <MenuItem
              glyph={MonitorX}
              onClick={onShowRequirements}
            >
              {t('game.requirements', 'System requirements')}
            </MenuItem>
          )}
          {showModifyItem && (
            <MenuItem
              glyph={HardDriveDownload}
              onClick={onShowModifyInstall}
            >
              {t('game.modify', 'Modify installation')}
            </MenuItem>
          )}
          {isInstalled && (
            <MenuItem glyph={FolderOpen} onClick={onBrowseFiles}>
              {t('button.browse_files', 'Browse files')}
            </MenuItem>
          )}
          {hasWine && (
            <MenuItem glyph={Wine} onClick={onBrowsePrefix}>
              {t('button.browse_wine_prefix', 'Browse Wine prefix')}
            </MenuItem>
          )}
        </div>
      </div>
    </>
  )
}
