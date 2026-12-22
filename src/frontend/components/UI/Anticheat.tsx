import type { TFunction } from 'i18next'
import { Link, Alert } from 'frontend/components/UI/basics'
import { MouseEvent, useContext, useId, useState } from 'react'
import { AntiCheatInfo, Runner } from 'common/types'
import { createNewWindow } from 'frontend/helpers'
import { isFortniteOnLinux } from 'frontend/helpers/games'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import Button from './Button'
import { DetailList } from './layout'

const TITLE = 'Fortnite on Linux (beta)'
const GUIDE = 'https://www.easy.ac/support/articles#linux-setup'

function FortniteLinuxCopy() {
  const { t } = useTranslation()

  const onGuideClick = (event: MouseEvent) => {
    event.preventDefault()
    createNewWindow(GUIDE)
  }

  return (
    <>
      <span className="fortniteLinuxCopy__body">
        {t(
          'anticheat.fortnite_linux.body',
          "Epic has enabled Easy Anti-Cheat for Linux in Fortnite. Fortnite runs in Heroic through Proton on systems that meet Epic's requirements: Secure Boot (using your distro's keys), TPM 2.0, and IOMMU enabled."
        )}
      </span>
      <span className="fortniteLinuxCopy__caveat">
        {t(
          'anticheat.fortnite_linux.caveat',
          'Steam Deck and SteamOS are not supported for Fortnite yet.'
        )}
      </span>
      <span className="fortniteLinuxCopy__trackerNote">
        {t(
          'anticheat.fortnite_linux.tracker_note',
          'AreWeAntiCheatYet may still list Fortnite as unsupported.'
        )}
      </span>
      <Link
        external
        href={GUIDE}
        className="fortniteLinuxCopy__guide"
        onClick={onGuideClick}
      >
        {t('anticheat.fortnite_linux.guide', "Read Epic's Linux setup guide")}
      </Link>
    </>
  )
}

export function FortniteLinuxNotice() {
  const { t } = useTranslation()

  return (
    <Alert
      className="anticheatInfo"
      variant="info"
      title={t('anticheat.fortnite_linux.title', TITLE)}
    >
      <FortniteLinuxCopy />
    </Alert>
  )
}

export const getFortniteLinuxConfirmOptions = (
  t: TFunction,
  handleInstall: (path?: string, ignoreAnticheat?: boolean) => unknown,
  path?: string
) => ({
  title: t('anticheat.fortnite_linux.title', TITLE),
  message: <FortniteLinuxCopy />,
  buttons: [
    {
      text: t(
        'anticheat.fortnite_linux.continue_installation',
        'Continue installation'
      ),
      onClick: () => {
        void handleInstall(path, true)
      }
    },
    {
      text: t('button.cancel', 'Cancel'),
      onClick: () => null
    }
  ]
})

type Props = {
  anticheatInfo: AntiCheatInfo | null
  appName?: string
  runner?: Runner
  // Lets stories and tests pick the platform without the app context.
  platform?: NodeJS.Platform | 'unknown'
  compact?: boolean
}

const awacyUrl = 'https://areweanticheatyet.com/'

const VARIANTS = {
  Supported: 'success',
  Running: 'success',
  Working: 'success',
  Broken: 'error',
  Denied: 'error'
} as const

export default function Anticheat({
  anticheatInfo,
  appName,
  runner,
  platform: platformOverride,
  compact = false
}: Props) {
  const { t } = useTranslation()
  const { platform: contextPlatform } = useContext(ContextProvider)
  const platform = platformOverride ?? contextPlatform
  const [expanded, setExpanded] = useState(!compact)
  const detailsId = useId()

  // Fortnite on Linux has its own notice, shown even when AreWeAntiCheatYet
  // has no data for it.
  if (isFortniteOnLinux(platform, { appName, runner })) {
    return <FortniteLinuxNotice />
  }

  if (!anticheatInfo) {
    return null
  }

  const variant = VARIANTS[anticheatInfo.status] ?? 'warning'
  const mayNotWork = ['Denied', 'Broken', 'Unknown'].includes(
    anticheatInfo.status
  )

  const latestUpdate =
    anticheatInfo.reference ||
    anticheatInfo.updates[anticheatInfo.updates.length - 1]?.reference

  const onLastReferenceClick = (event: MouseEvent) => {
    event.preventDefault()
    createNewWindow(latestUpdate)
  }

  const onAWACYClick = (event: MouseEvent) => {
    event.preventDefault()
    createNewWindow(awacyUrl)
  }

  const items = [
    {
      label: t('anticheat.anticheats', 'Anticheats'),
      value: anticheatInfo.anticheats.length
        ? anticheatInfo.anticheats.join(', ')
        : t('anticheat.removed', 'Anticheat removed')
    },
    {
      label: t('anticheat.status', 'Status'),
      value: (
        <>
          {anticheatInfo.status}
          {latestUpdate && (
            <>
              {' '}
              <a className="link" href="#" onClick={onLastReferenceClick}>
                ({t('anticheat.reference', 'Reference')})
              </a>
            </>
          )}
        </>
      )
    }
  ]

  if (platform === 'linux') {
    items.push({
      label: t('anticheat.source', 'Source'),
      value: (
        <a className="link" href="#" onClick={onAWACYClick}>
          AreWeAntiCheatYet
        </a>
      )
    })
  }

  const body = (
    <>
      {mayNotWork && (
        <p className="anticheatInfo__note">
          {t(
            'anticheat.multiplayer_may_not_work',
            'Multiplayer features may not work due to denied or broken anticheat support.'
          )}
        </p>
      )}
      <DetailList layout="inline" items={items} />
    </>
  )

  if (compact) {
    return (
      <Alert
        className="anticheatInfo anticheatInfo--compact"
        title={t('anticheat.title', 'This game includes anticheat software')}
        variant={variant}
      >
        {mayNotWork && !expanded && (
          <span className="anticheatInfo__summary">
            {t(
              'anticheat.multiplayer_may_not_work',
              'Multiplayer features may not work due to denied or broken anticheat support.'
            )}
          </span>
        )}
        <Button
          variant="link"
          className="anticheatInfo__detailsToggle"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded
            ? t('install.anticheat.hideDetails', 'Hide details')
            : t('install.anticheat.details', 'Details')}
        </Button>
        <div
          id={detailsId}
          className="anticheatInfo__details"
          hidden={!expanded}
        >
          {body}
        </div>
      </Alert>
    )
  }

  return (
    <Alert
      className="anticheatInfo"
      title={t('anticheat.title', 'This game includes anticheat software')}
      variant={variant}
    >
      {body}
    </Alert>
  )
}
