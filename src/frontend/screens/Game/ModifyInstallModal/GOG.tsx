import { GameInfo } from 'common/types'
import { GogInstallInfo } from 'common/types/gog'
import {
  InfoBox,
  ToggleSwitch,
  UpdateComponent,
  TabPanel
} from 'frontend/components/UI'
import { getInstallInfo, getPreferredInstallLanguage } from 'frontend/helpers'
import DLCDownloadListing from 'frontend/screens/Library/components/InstallModal/DownloadDialog/DLCDownloadListing'
import { useEffect, useMemo, useState } from 'react'
import { Tabs, Tab } from '@mui/material'
import { useTranslation } from 'react-i18next'
import BuildSelector from 'frontend/screens/Library/components/InstallModal/DownloadDialog/BuildSelector'
import GameLanguageSelector from 'frontend/screens/Library/components/InstallModal/DownloadDialog/GameLanguageSelector'
import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd'
import classNames from 'classnames'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faGripLines } from '@fortawesome/free-solid-svg-icons'
import { faXmarkCircle } from '@fortawesome/free-regular-svg-icons'
import BranchSelector from 'frontend/screens/Library/components/InstallModal/DownloadDialog/BranchSelector'
import { ModalContent, ModalFooter } from 'frontend/components/UI/Modal'
import Button from 'frontend/components/UI/Button'

interface GOGModifyInstallModal {
  gameInfo: GameInfo
  onClose: () => void
}

export default function GOGModifyInstallModal({
  gameInfo,
  onClose
}: GOGModifyInstallModal) {
  const { t, i18n } = useTranslation('gamepage')
  const { t: tr } = useTranslation()
  const isLinux = gameInfo.install.platform === 'linux'
  const [gameInstallInfo, setGameInstallInfo] = useState<GogInstallInfo>()

  const [installLanguage, setInstallLanguage] = useState<string>(
    gameInfo.install.language ?? 'en-US'
  )

  const [branch, setBranch] = useState<string | undefined>(
    gameInfo.install.branch
  )
  const [savedBranchPassword, setSavedBranchPassword] = useState<string>('')

  // undefined means latest from current branch
  const [selectedBuild, setSelectedBuild] = useState<string | undefined>(
    gameInfo.install.pinnedVersion ? gameInfo.install.buildId : undefined
  )

  const [installedDlcs, setInstalledDlcs] = useState<string[]>([])

  const [detectedMods, setDetectedMods] = useState<string[]>([])
  const [enabledModsList, setEnabledModsList] = useState<string[]>(
    gameInfo.install.cyberpunk?.modsToLoad || []
  )
  const [modsEnabled, setModsEnabled] = useState<boolean>(
    gameInfo.install.cyberpunk?.modsEnabled || false
  )

  const redModInstalled = gameInfo.install.installedDLCs?.includes('1597316373')

  const [currentTab, setCurrentTab] = useState('updates')

  const handleConfirm = () => {
    const gameBuild = selectedBuild || builds[0]?.build_id
    const versionPinned = !!selectedBuild
    const buildModified = gameBuild !== gameInfo.install.buildId
    const languageModified = installLanguage !== gameInfo.install.language
    const branchModified = branch !== gameInfo.install.branch

    const dlcModified =
      [...installedDlcs].sort().join() !==
      [...(gameInfo.install.installedDLCs || [])].sort().join()

    if (redModInstalled) {
      window.api.setCyberpunModConfig({
        enabled: modsEnabled,
        modsToLoad: detectedMods.filter((mod) => enabledModsList.includes(mod))
      })
    }

    const gameModified =
      (!isLinux && (buildModified || branchModified)) ||
      languageModified ||
      dlcModified

    if (gameModified) {
      // Create update
      window.api.updateGame({
        gameInfo,
        appName: gameInfo.app_name,
        runner: gameInfo.runner,
        installDlcs: installedDlcs,
        installLanguage: installLanguage,
        branch: branch,
        build: selectedBuild
      })
    }

    // Update version pin
    window.api.changeGameVersionPinnedStatus(
      gameInfo.app_name,
      gameInfo.runner,
      versionPinned
    )

    onClose()
  }

  useEffect(() => {
    void window.api
      .getPrivateBranchPassword(gameInfo.app_name)
      .then(setSavedBranchPassword)
  }, [])

  useEffect(() => {
    let isCurrent = true
    void getInstallInfo(
      gameInfo.app_name,
      'gog',
      gameInfo.install.platform || 'windows',
      undefined,
      branch || gameInfo.install.branch
    ).then((info) => {
      if (!info || !isCurrent) return
      const { manifest } = info as GogInstallInfo
      setGameInstallInfo(info as GogInstallInfo)
      setInstalledDlcs(gameInfo.install.installedDLCs || [])
      if (
        manifest.languages &&
        !manifest.languages.includes(installLanguage)
      ) {
        setInstallLanguage(
          getPreferredInstallLanguage(manifest.languages, i18n.languages)
        )
      }
    })
    return () => {
      isCurrent = false
    }
  }, [branch, savedBranchPassword])

  const manifest = gameInstallInfo?.manifest
  const installLanguages = [...(manifest?.languages ?? [])].sort()
  const branches = gameInstallInfo?.game.branches ?? []
  const builds = useMemo(
    () =>
      (manifest?.builds ?? [])
        .filter((build) => build.branch === (branch || null))
        .sort(
          (a, b) => Date.parse(b.date_published) - Date.parse(a.date_published)
        ),
    [manifest, branch]
  )

  // A kept version has to be one of the chosen channel
  useEffect(() => {
    if (!builds.length) return
    const { buildId } = gameInfo.install
    setSelectedBuild(
      (current) =>
        current &&
        (builds.some((build) => build.build_id === buildId)
          ? buildId
          : builds[0].build_id)
    )
  }, [builds, gameInfo.install])

  useEffect(() => {
    if (!redModInstalled) return
    void window.api.getAvailableCyberpunkMods().then((mods) => {
      const ordered = enabledModsList.filter((mod) => mods.includes(mod))
      const detected = [...new Set([...ordered, ...mods])]
      setDetectedMods(detected)
      if (!enabledModsList.length) setEnabledModsList(detected)
    })
  }, [redModInstalled])

  const DLCList = gameInstallInfo?.game.owned_dlc || []

  return gameInstallInfo ? (
    <>
      <ModalContent>
        <Tabs
          value={currentTab}
          onChange={(e, newVal) => setCurrentTab(newVal)}
          aria-label="settings tabs"
          variant="scrollable"
        >
          <Tab
            value={'updates'}
            label={t('modifyInstall.versionCollapsable', 'Game Version')}
          />
          <Tab
            value={'dlc'}
            label={t('modifyInstall.dlcsCollapsible', 'DLC')}
          />
          {redModInstalled && (
            <Tab
              value={'redmod'}
              label={t(
                'modifyInstall.redMod.collapsible',
                'REDmod Integration'
              )}
            />
          )}
        </Tabs>
        <TabPanel value={currentTab} index={'updates'}>
          {!!branches.length && (
            <div className="ModifyInstall__branch">
              <BranchSelector
                appName={gameInfo.app_name}
                branches={branches}
                branch={branch}
                setBranch={setBranch}
                savedBranchPassword={savedBranchPassword}
                onPasswordChange={setSavedBranchPassword}
              />
            </div>
          )}

          <div className="ModifyInstall__languages">
            <GameLanguageSelector
              installLanguages={installLanguages}
              setInstallLanguage={setInstallLanguage}
              installPlatform={gameInfo.install.platform ?? 'windows'}
              installLanguage={installLanguage}
            />
          </div>

          {!!builds.length && (
            <div className="ModifyInstall__version">
              <BuildSelector
                gameBuilds={builds}
                selectedBuild={selectedBuild}
                setSelectedBuild={setSelectedBuild}
              />
            </div>
          )}
        </TabPanel>
        <TabPanel value={currentTab} index={'dlc'}>
          <div className="ModifyInstall__gogDlcs">
            {DLCList.length > 0 ? (
              <DLCDownloadListing
                DLCList={DLCList}
                dlcsToInstall={installedDlcs}
                setDlcsToInstall={setInstalledDlcs}
              />
            ) : (
              <div className="emptyState">
                <FontAwesomeIcon icon={faXmarkCircle} />
                <p>{t('modifyInstall.nodlcs', 'No DLC available')}</p>
              </div>
            )}
          </div>
        </TabPanel>

        {/* REDMod compatibility */}
        <TabPanel value={currentTab} index={'redmod'}>
          <DragDropContext
                        onDragEnd={({ source, destination }) => {
              if (!destination || destination.index === source.index) return
              const mods = [...detectedMods]
              mods.splice(destination.index, 0, ...mods.splice(source.index, 1))
              setDetectedMods(mods)
            }}
          >
            <div className="ModifyInstall__redMod">
              <label htmlFor="REDenableMods">
                <ToggleSwitch
                  htmlId="REDenableMods"
                  value={modsEnabled}
                  handleChange={() => setModsEnabled(!modsEnabled)}
                  title={t('modifyInstall.redMod.enable', 'Enable mods')}
                />
              </label>

              <div className="modsHelpWrapper">
                <InfoBox text="infobox.help">
                  <p>The list below contains all mods detected by REDmod.</p>
                  <p>
                    Mods can be reordered, which will alter the load order. E.g
                    if two mods modify same file, the mod that is lower in the
                    list will overwrite the changes of the other one.
                  </p>
                  <p>At least one mod has to be enabled</p>
                  <p>
                    Checkbox &quot;Enable mods&quot; decides whether the game
                    should be launched with mods. Mod deployment log can be
                    found within the game log
                  </p>
                </InfoBox>
              </div>

              <Droppable droppableId="mods">
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    className={classNames('mods', {
                      draggingOver: snapshot.isDraggingOver
                    })}
                    {...provided.droppableProps}
                  >
                    {detectedMods.map((mod, index) => (
                      <Draggable
                        key={`mod-${mod}`}
                        draggableId={mod}
                        index={index}
                      >
                        {(provided) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            className="modDraggable"
                          >
                            <label htmlFor={`mod-${mod}`}>
                              <ToggleSwitch
                                htmlId={`mod-${mod}`}
                                title={mod}
                                value={enabledModsList.includes(mod)}
                                handleChange={() =>
                                  setEnabledModsList((enabled) => {
                                    const others = enabled.filter(
                                      (name) => name !== mod
                                    )
                                    if (others.length === enabled.length) {
                                      return [...enabled, mod]
                                    }
                                    // At least one has to stay
                                    return others.length ? others : enabled
                                  })
                                }
                              />
                            </label>
                            <div {...provided.dragHandleProps}>
                              <FontAwesomeIcon icon={faGripLines} width={40} />
                            </div>
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </div>
          </DragDropContext>
        </TabPanel>
      </ModalContent>
      <ModalFooter>
        <Button onClick={handleConfirm}>{tr('box.apply', 'Apply')}</Button>
      </ModalFooter>
    </>
  ) : (
    <ModalContent>
      <UpdateComponent />
    </ModalContent>
  )
}
