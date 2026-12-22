import { Trans, useTranslation } from 'react-i18next'
import {
  SelectField,
  ToggleSwitch,
  TextInputField
} from 'frontend/components/UI'
import { getIntlLocale, size } from 'frontend/helpers'
import { BuildItem } from 'common/types/gog'
import React, { useEffect, useState, useMemo, type ReactNode } from 'react'
import { Modal, ModalContent, ModalFooter } from 'frontend/components/UI/Modal'
import Button from 'frontend/components/UI/Button'
import { InstallPlatform } from 'common/types'
import { MenuItem } from '@mui/material'
import { SteamInstallLibrary } from 'common/types/steam'
import { ToggleSwitch } from 'frontend/components/UI/fields'
import { SettingsCard } from 'frontend/components/UI/layout'
import { DLCInfo } from 'common/types/legendary'

export type InstallTab = 'installation' | 'components' | 'dlcs' | 'wine'

export type DlcMasterState = 'all' | 'partial' | 'none'

export function getVisibleInstallTabs({
  hasComponents,
  hasDlcs,
  hasWine
}: {
  hasComponents: boolean
  hasDlcs: boolean
  hasWine: boolean
}): InstallTab[] {
  return [
    'installation',
    ...(hasComponents ? (['components'] as const) : []),
    ...(hasDlcs ? (['dlcs'] as const) : []),
    ...(hasWine ? (['wine'] as const) : [])
  ]
}

export function getDlcMasterState(
  selected: string[],
  all: string[]
): DlcMasterState {
  const selectedCount = all.filter((id) => selected.includes(id)).length

  if (selectedCount === 0) {
    return 'none'
  }

  return selectedCount === all.length ? 'all' : 'partial'
}

export function toggleAllDlcs(state: DlcMasterState, all: string[]): string[] {
  return state === 'all' ? [] : [...all]
}

interface InstallSize {
  download_size: number
  disk_size: number
}

// Base plus picked DLC sizes
export function selectedInstallSize(
  base: InstallSize,
  dlcs: Array<{ app_name: string } & Partial<InstallSize>>,
  selected: string[]
): InstallSize {
  return dlcs
    .filter((dlc) => selected.includes(dlc.app_name))
    .reduce(
      (total, dlc) => ({
        download_size: total.download_size + (dlc.download_size ?? 0),
        disk_size: total.disk_size + (dlc.disk_size ?? 0)
      }),
      { ...base }
    )
}

export function AnticheatDisabledMessage() {
  const { i18n } = useTranslation('gamepage')

  return (
    <Trans
      i18nKey="install.anticheat-warning.disabled_installation"
      ns="gamepage"
      i18n={i18n}
      shouldUnescape
    >
      This game uses anticheat software that is not compatible with your
      operating system or the support was not enabled by the game developers.
      This means that the multiplayer features will not work, and there is
      nothing you (or the Heroic team) can do about it.
      <br />
      <br />
      To install this game and try it anyway, go to Settings, Advanced, and
      check the option to allow the installation of games with broken or denied
      anticheat.
      <br />
      <br />
      Note that there is no solution for this and you will risk getting banned
      in the game.
    </Trans>
  )
}

interface BuildSelectorProps {
  gameBuilds: BuildItem[]
  selectedBuild?: string
  setSelectedBuild: (build?: string) => void
}

export function BuildSelector({
  gameBuilds,
  selectedBuild,
  setSelectedBuild
}: BuildSelectorProps) {
  const { t, i18n } = useTranslation('gamepage')

  const getFormattedDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString(getIntlLocale(i18n.language))
  }

  return (
    <>
      <label htmlFor="buildsSelectorToggle">
        <ToggleSwitch
          title={`${t(
            'game.builds.toggle',
            'Keep the game at specific version'
          )}`}
          htmlId="buildsSelectorToggle"
          value={!!selectedBuild}
          handleChange={() => {
            if (selectedBuild) {
              setSelectedBuild(undefined)
            } else {
              setSelectedBuild(gameBuilds[0].build_id)
            }
          }}
        />
      </label>

      {!!selectedBuild && !!gameBuilds.length && (
        <SelectField
          label={`${t('game.builds.buildsSelector', 'Select game version')}`}
          htmlId="buildsSelectorField"
          value={selectedBuild}
          disabled={gameBuilds.length <= 1}
          onChange={(e) => setSelectedBuild(e.target.value)}
        >
          {gameBuilds.map((build) => (
            <MenuItem key={`build-${build.build_id}`} value={build.build_id}>
              <>
                {t('game.builds.version', 'Version')} {build.version_name} -{' '}
                {getFormattedDate(build.date_published)}
              </>
            </MenuItem>
          ))}
        </SelectField>
      )}
    </>
  )
}

interface BranchSelectorProps {
  appName: string
  branches: Array<string | null>
  branch?: string
  savedBranchPassword: string
  setBranch: (branch?: string) => void
  onPasswordChange: (password: string) => void
}

export function BranchSelector({
  appName,
  branches,
  branch,
  savedBranchPassword,
  setBranch,
  onPasswordChange
}: BranchSelectorProps) {
  const { t } = useTranslation('gamepage')
  const { t: tr } = useTranslation()

  const [showBranchPasswordInput, setShowBranchPasswordInput] =
    useState<boolean>(false)
  const [branchPassword, setBranchPassword] =
    useState<string>(savedBranchPassword)

  useEffect(() => {
    setBranchPassword(savedBranchPassword)
  }, [savedBranchPassword])

  return (
    <div>
      {showBranchPasswordInput && (
        <Modal size="sm" onClose={() => setShowBranchPasswordInput(false)}>
          <ModalContent className="ModifyInstall__branchPassword">
            <TextInputField
              htmlId="private-branch-password-input"
              value={branchPassword}
              type={'password'}
              onChange={(newValue) => setBranchPassword(newValue)}
              placeholder={t(
                'game.branch.password',
                'Set private channel password'
              )}
            />
          </ModalContent>
          <ModalFooter>
            <Button
              onClick={() => {
                setShowBranchPasswordInput(false)
                window.api
                  .setPrivateBranchPassword(appName, branchPassword)
                  .finally(() => {
                    onPasswordChange(branchPassword)
                  })
              }}
            >
              {tr('box.ok', 'OK')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setShowBranchPasswordInput(false)
                setBranchPassword(savedBranchPassword)
              }}
            >
              {tr('button.cancel', 'Cancel')}
            </Button>
          </ModalFooter>
        </Modal>
      )}

      <SelectField
        label={t('game.branch.select', 'Select beta channel')}
        htmlId="modify-branches"
        value={String(branch)}
        onChange={(e) => {
          const value = e.target.value
          if (value === 'null') {
            setBranch()
          } else if (value === 'heroic-update-passwordOption') {
            setShowBranchPasswordInput(true)
          } else {
            setBranch(e.target.value)
          }
        }}
      >
        {branches.map((branch) => (
          <MenuItem value={String(branch)} key={String(branch)}>
            {branch || t('game.branch.disabled', 'Disabled')}
          </MenuItem>
        ))}
        <MenuItem value={'heroic-update-passwordOption'}>
          {t(
            'game.branch.setPrivateBranchPassword',
            'Set private channel password'
          )}
        </MenuItem>
      </SelectField>
    </div>
  )
}

interface GameLanguageSelectorProps {
  installLanguages: string[]
  installLanguage: string
  installPlatform: InstallPlatform
  setInstallLanguage: (value: string) => void
  // Display locale per value
  languageLocales?: Record<string, string>
}

export function GameLanguageSelector({
  installLanguages,
  installLanguage,
  setInstallLanguage,
  installPlatform,
  languageLocales
}: GameLanguageSelectorProps) {
  const { t, i18n } = useTranslation('gamepage')
  const getLanguageName = useMemo(() => {
    return (language: string) => {
      try {
        const locale = (languageLocales?.[language] ?? language).replace(
          '_',
          '-'
        )
        const displayNames = new Intl.DisplayNames(
          [locale, ...i18n.languages, 'en'],
          {
            type: 'language',
            style: 'long'
          }
        )
        return displayNames.of(locale)
      } catch {
        return language
      }
    }
  }, [i18n.languages, installPlatform, languageLocales])

  return (
    <SelectField
      label={`${t('game.language', 'Language')}:`}
      htmlId="languagePick"
      value={installLanguage}
      disabled={installLanguages?.length === 1}
      onChange={(e) => setInstallLanguage(e.target.value)}
    >
      {installLanguages &&
        installLanguages.map((value) => (
          <MenuItem value={value} key={value}>
            {getLanguageName(value)}
          </MenuItem>
        ))}
    </SelectField>
  )
}

interface SteamLibrarySelectorProps {
  libraries: SteamInstallLibrary[]
  selectedPath: string
  onChange: (path: string) => void
  /** Overrides the default "Install Path" label. */
  label?: string
  /** Replaces the default no-library message. */
  emptyMessage?: string
  /** Actions shown under the no-library message. */
  emptyActions?: ReactNode
}

/**
 * Drive/library picker for installing a Steam game. Steam installs into a
 * library folder (one per drive), so instead of a free-form folder browser we
 * let the user choose one of the library folders Aurelia reports, annotated
 * with each drive's free space.
 */
export function SteamLibrarySelector({
  libraries,
  selectedPath,
  onChange,
  label: customLabel,
  emptyMessage,
  emptyActions
}: SteamLibrarySelectorProps) {
  const { t } = useTranslation('gamepage')
  const label =
    customLabel ?? t('install.steam-path', 'Install Path (Steam library)')

  const sourceLabel = (library: SteamInstallLibrary) =>
    library.source === 'windows'
      ? ` (${t('install.steam-windows-library', 'Windows Steam')})`
      : ''

  if (!libraries.length) {
    return (
      <div className="InstallModal__steamLibraryNotice">
        <span>
          {emptyMessage ??
            t(
              'install.steam-no-libraries',
              'No Steam library folders found — add a drive in Steam first.'
            )}
        </span>
        {emptyActions && (
          <div className="InstallModal__steamLibraryActions">
            {emptyActions}
          </div>
        )}
      </div>
    )
  }

  if (libraries.length === 1) {
    const library = libraries[0]
    return (
      <div className="InstallModal__steamLibraryNotice">
        <span>
          {t(
            'install.steam-single-library',
            'This game will be installed on your Steam library'
          )}
        </span>
        <span className="smallInputInfo">
          {library.free_bytes !== null
            ? `${library.path} (${size(library.free_bytes)} ${t(
                'install.free',
                'free'
              )})${sourceLabel(library)}`
            : `${library.path}${sourceLabel(library)}`}
        </span>
      </div>
    )
  }

  // Guard against a value that isn't (yet) one of the options, which MUI warns
  // about — fall back to the first library.
  const value = libraries.some((lib) => lib.path === selectedPath)
    ? selectedPath
    : libraries[0].path

  return (
    <SelectField
      label={label}
      htmlId="steamLibrarySelector"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {libraries.map((lib) => (
        <MenuItem key={lib.path} value={lib.path}>
          {lib.free_bytes !== null
            ? `${lib.path}  (${size(lib.free_bytes)} ${t(
                'install.free',
                'free'
              )})${sourceLabel(lib)}`
            : `${lib.path}${sourceLabel(lib)}`}
        </MenuItem>
      ))}
    </SelectField>
  )
}

interface Props {
  DLCList: DLCInfo[]
  dlcsToInstall: string[]
  setDlcsToInstall: (dlcs: string[]) => void
  // Size text per DLC
  dlcSizes?: Record<string, string>
}

export const DLCDownloadListing: React.FC<Props> = ({
  DLCList,
  setDlcsToInstall,
  dlcsToInstall,
  dlcSizes
}) => {
  const { t } = useTranslation()

  if (!DLCList) {
    return null
  }

  const allIds = DLCList.map(({ app_name }) => app_name)
  const masterState: DlcMasterState = getDlcMasterState(dlcsToInstall, allIds)

  const handleAllDlcs = () => {
    setDlcsToInstall(toggleAllDlcs(masterState, allIds))
  }

  const handleDlcToggle = (appName: string) => {
    const newDlcsToInstall = [...dlcsToInstall]
    if (newDlcsToInstall.includes(appName)) {
      newDlcsToInstall.splice(newDlcsToInstall.indexOf(appName), 1)
    } else {
      newDlcsToInstall.push(appName)
    }
    setDlcsToInstall(newDlcsToInstall)
  }

  return (
    <SettingsCard title={t('install.dlc.title', 'Select to install')}>
      <div className="InstallModal__dlcMaster">
        <ToggleSwitch
          htmlId="allDlcsSwitch"
          value={masterState === 'all'}
          indeterminate={masterState === 'partial'}
          handleChange={handleAllDlcs}
          title={t('dlc.installDlcs', 'Install all DLCs')}
          description={t(
            'install.dlc.selectAllDescription',
            'Install every DLC available for this game.'
          )}
        />
      </div>
      <div className="InstallModal__dlcsList">
        {DLCList.map(({ title, app_name }) => (
          <ToggleSwitch
            key={app_name}
            htmlId={`dlcSelector-${app_name}`}
            value={dlcsToInstall.includes(app_name)}
            title={title}
            description={dlcSizes?.[app_name]}
            handleChange={() => handleDlcToggle(app_name)}
          />
        ))}
      </div>
    </SettingsCard>
  )
}
