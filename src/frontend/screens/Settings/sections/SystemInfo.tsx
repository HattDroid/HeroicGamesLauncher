import React from 'react'
import AMDLogo from 'frontend/assets/amd-logo.svg?react'
import NVIDIALogo from 'frontend/assets/nvidia-logo.svg?react'
import IntelLogo from 'frontend/assets/intel-logo.svg?react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faApple, faLinux, faWindows } from '@fortawesome/free-brands-svg-icons'
import { SpecCard, ProgressBar, Skeleton } from 'frontend/components/UI'
import { type SystemInformation } from 'backend/utils/systeminfo'
import { useTranslation } from 'react-i18next'
import HeroicIcon from 'frontend/assets/heroic-icon.svg?react'
import { useAwaited } from 'frontend/hooks/useAwaited'
import SteamDeckLogo from 'frontend/assets/steam-deck-logo.svg?react'
import './index.scss'

interface vendorLogoProps {
  model?: string
}

function VendorLogo({ model }: vendorLogoProps) {
  if (!model) return <></>

  model = model.toLowerCase()

  if (model.includes('nvidia'))
    return <NVIDIALogo className="logo fillWithThemeColor" />
  if (model.includes('amd') || model.includes('advanced micro devices'))
    return <AMDLogo className="logo fillWithThemeColor" />
  if (model.includes('intel'))
    return <IntelLogo className="logo fillWithThemeColor" />
  if (model.includes('apple'))
    return <FontAwesomeIcon icon={faApple} className="logo" />
  return <></>
}

function CPUCard({ cpu }: { cpu: SystemInformation['CPU'] }) {
  const { model, cores } = cpu
  const { t } = useTranslation()

  return (
    <SpecCard
      title={t('settings.systemInformation.cpu', 'CPU')}
      media={<VendorLogo model={model} />}
    >
      <span className="SpecCard__value">{model}</span>
      <span className="SpecCard__meta">
        {t('settings.systemInformation.cpuCores', '{{numOfCores}} cores', {
          numOfCores: cores
        })}
      </span>
    </SpecCard>
  )
}

interface GPUCardProps {
  gpu: SystemInformation['GPUs'][number]
  gpuNumber: number
  showNumber: boolean
}

function GPUCard({ gpu, gpuNumber, showNumber }: GPUCardProps) {
  const {
    vendorString,
    deviceString,
    deviceId,
    vendorId,
    subdeviceId,
    subvendorId,
    driverVersion
  } = gpu
  const { t } = useTranslation()

  const headingText = showNumber
    ? t('settings.systemInformation.gpuWithNumber', 'GPU {{number}}', {
        number: gpuNumber + 1
      })
    : t('settings.systemInformation.gpu', 'GPU')

  return (
    <SpecCard title={headingText} media={<VendorLogo model={vendorString} />}>
      <span className="SpecCard__value">{deviceString}</span>
      <span className="SpecCard__meta">
        {t(
          'settings.systemInformation.gpuDriver',
          'Driver: {{driverVersion}}',
          { driverVersion }
        )}
      </span>
      <span className="SpecCard__meta">
        DID={deviceId} VID={vendorId}, DSID={subdeviceId} VSID={subvendorId}
      </span>
    </SpecCard>
  )
}

interface memoryProps {
  memory: SystemInformation['memory']
}

function MemoryProgress({ memory }: memoryProps) {
  const { total, used, totalFormatted, usedFormatted } = memory
  const { t } = useTranslation()

  const memoryUsedInPercent = (used / total) * 100

  return (
    <SpecCard title={t('settings.systemInformation.memory', 'Memory')}>
      <span className="SpecCard__value">
        {t(
          'settings.systemInformation.memoryUsage',
          '{{usedGib}} of {{totalGib}}',
          { usedGib: usedFormatted, totalGib: totalFormatted }
        )}
      </span>
      <ProgressBar value={memoryUsedInPercent} tone="success" />
      <span className="SpecCard__meta">
        {t(
          'settings.systemInformation.memoryPercent',
          '{{percentUsed}}% used',
          {
            percentUsed: Math.round(memoryUsedInPercent)
          }
        )}
      </span>
    </SpecCard>
  )
}

interface OSLogoProps {
  platform: string
}

function OSLogo({ platform }: OSLogoProps) {
  if (platform === 'win32')
    return <FontAwesomeIcon icon={faWindows} className="logo" />
  if (platform === 'darwin')
    return <FontAwesomeIcon icon={faApple} className="logo" />
  if (platform === 'linux')
    return <FontAwesomeIcon icon={faLinux} className="logo" />
  return <></>
}

interface OSInfoProps {
  os: SystemInformation['OS']
  isFlatpak: boolean
}

function OSInfo({ os, isFlatpak }: OSInfoProps) {
  const { t } = useTranslation()

  return (
    <SpecCard
      title={t('settings.systemInformation.os', 'Operating system')}
      media={<OSLogo platform={os.platform} />}
    >
      <span className="SpecCard__value">
        {isFlatpak
          ? t(
              'settings.systemInformation.osNameFlatpak',
              '{{osName}} (inside Flatpak)',
              { osName: os.name }
            )
          : os.name}
      </span>
      <span className="SpecCard__meta">
        {t(
          'settings.systemInformation.osVersion',
          'Version {{versionNumber}}',
          { versionNumber: os.version }
        )}
      </span>
    </SpecCard>
  )
}

interface softwareProps {
  software: SystemInformation['softwareInUse']
}

function SoftwareInfo({ software }: softwareProps) {
  const { t } = useTranslation()

  const {
    heroicVersion,
    legendaryVersion,
    gogdlVersion,
    cometVersion,
    nileVersion,
    aureliaVersion
  } = software

  const rows = [
    { key: 'Heroic', value: heroicVersion },
    { key: 'Legendary', value: legendaryVersion },
    { key: 'Gogdl', value: gogdlVersion },
    { key: 'Comet', value: cometVersion },
    { key: 'Nile', value: nileVersion },
    { key: 'Aurelia', value: aureliaVersion }
  ]

  return (
    <SpecCard
      title={t('settings.systemInformation.software', 'Software')}
      media={<HeroicIcon className="heroic-icon" />}
    >
      <ul className="SpecCard__list">
        {rows.map(({ key, value }) => (
          <li key={key} className="SpecCard__listRow">
            <span className="SpecCard__listKey">{key}</span>
            <span className="SpecCard__listValue">{value}</span>
          </li>
        ))}
      </ul>
    </SpecCard>
  )
}

interface SystemSpecificationsProps {
  systemInformation: SystemInformation
}

function SystemSpecifications({
  systemInformation
}: SystemSpecificationsProps) {
  return (
    <>
      <CPUCard cpu={systemInformation.CPU} />
      <MemoryProgress memory={systemInformation.memory} />
      {systemInformation.GPUs.map((gpu, index) => (
        <GPUCard
          key={index}
          gpu={gpu}
          gpuNumber={index}
          showNumber={systemInformation.GPUs.length !== 1}
        />
      ))}
    </>
  )
}

function SteamDeckSystemSpecifications({
  systemInformation
}: SystemSpecificationsProps) {
  const { t } = useTranslation()

  return (
    <>
      <SpecCard
        title={t('settings.systemInformation.systemModel', 'System model')}
        media={<SteamDeckLogo className="logo fillWithThemeColor" />}
      >
        <span className="SpecCard__value">
          {t('settings.systemInformation.steamDeck', 'Steam Deck {{model}}', {
            model: systemInformation.steamDeckInfo.model
          })}
        </span>
      </SpecCard>
      <SystemSpecifications systemInformation={systemInformation} />
    </>
  )
}

function SpecCardSkeleton() {
  return (
    <div className="SpecCard SpecCard--loading Panel Panel--translucent Panel--padding-md">
      <Skeleton width="30%" height="12px" />
      <Skeleton width="48px" height="48px" radius="var(--radius-sm)" />
      <Skeleton width="60%" height="18px" />
      <Skeleton width="38%" height="14px" />
    </div>
  )
}

export default function SystemInfo() {
  const systemInformation = useAwaited(window.api.systemInfo.get, false)
  if (!systemInformation) {
    return (
      <div className="systeminfo">
        <div className="systeminfo__grid">
          {[0, 1, 2, 3].map((i) => (
            <SpecCardSkeleton key={i} />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="systeminfo">
      <div className="systeminfo__grid">
        <SoftwareInfo software={systemInformation.softwareInUse} />
        {systemInformation.steamDeckInfo.isDeck ? (
          <SteamDeckSystemSpecifications
            systemInformation={systemInformation}
          />
        ) : (
          <SystemSpecifications systemInformation={systemInformation} />
        )}
        <OSInfo
          os={systemInformation.OS}
          isFlatpak={systemInformation.isFlatpak}
        />
      </div>
    </div>
  )
}
