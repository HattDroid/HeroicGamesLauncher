import AMDLogo from 'frontend/assets/amd-logo.svg?react'
import NVIDIALogo from 'frontend/assets/nvidia-logo.svg?react'
import IntelLogo from 'frontend/assets/intel-logo.svg?react'
import {
  SpecCard,
  ProgressBar,
  Skeleton,
  PlatformGlyph
} from 'frontend/components/UI'
import type { SystemInformation } from 'backend/utils/systeminfo'
import { useTranslation } from 'react-i18next'
import HeroicIcon from 'frontend/assets/heroic-icon.svg?react'
import { useAwaited } from 'frontend/hooks'
import SteamDeckLogo from 'frontend/assets/steam-deck-logo.svg?react'

function VendorLogo({ model = '' }: { model?: string }) {
  model = model.toLowerCase()

  if (model.includes('nvidia'))
    return <NVIDIALogo className="logo fillWithThemeColor" />
  if (model.includes('amd') || model.includes('advanced micro devices'))
    return <AMDLogo className="logo fillWithThemeColor" />
  if (model.includes('intel'))
    return <IntelLogo className="logo fillWithThemeColor" />
  if (model.includes('apple'))
    return <PlatformGlyph platform="mac" className="logo" />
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

function MemoryProgress({ memory }: { memory: SystemInformation['memory'] }) {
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

interface OSInfoProps {
  os: SystemInformation['OS']
  isFlatpak: boolean
}

function OSInfo({ os, isFlatpak }: OSInfoProps) {
  const { t } = useTranslation()

  return (
    <SpecCard
      title={t('settings.systemInformation.os', 'Operating system')}
      media={<PlatformGlyph platform={os.platform} className="logo" />}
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

function SoftwareInfo({
  software
}: {
  software: SystemInformation['softwareInUse']
}) {
  const { t } = useTranslation()

  const rows = {
    Zero: software.heroicVersion,
    Legendary: software.legendaryVersion,
    Gogdl: software.gogdlVersion,
    Comet: software.cometVersion,
    Nile: software.nileVersion,
    Aurelia: software.aureliaVersion
  }

  return (
    <SpecCard
      title={t('settings.systemInformation.software', 'Software')}
      media={<HeroicIcon className="heroic-icon" />}
    >
      <ul className="SpecCard__list">
        {Object.entries(rows).map(([key, value]) => (
          <li key={key} className="SpecCard__listRow">
            <span className="SpecCard__listKey">{key}</span>
            <span className="SpecCard__listValue">{value}</span>
          </li>
        ))}
      </ul>
    </SpecCard>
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
  const { t } = useTranslation()
  const info = useAwaited(window.api.systemInfo.get, false)

  return (
    <div className="systeminfo">
      <div className="systeminfo__grid">
        {!info ? (
          [0, 1, 2, 3].map((i) => <SpecCardSkeleton key={i} />)
        ) : (
          <>
            <SoftwareInfo software={info.softwareInUse} />
            {info.steamDeckInfo.isDeck && (
              <SpecCard
                title={t('settings.systemInformation.systemModel', 'System model')}
                media={<SteamDeckLogo className="logo fillWithThemeColor" />}
              >
                <span className="SpecCard__value">
                  {t(
                    'settings.systemInformation.steamDeck',
                    'Steam Deck {{model}}',
                    { model: info.steamDeckInfo.model }
                  )}
                </span>
              </SpecCard>
            )}
            <CPUCard cpu={info.CPU} />
            <MemoryProgress memory={info.memory} />
            {info.GPUs.map((gpu, index) => (
              <GPUCard
                key={index}
                gpu={gpu}
                gpuNumber={index}
                showNumber={info.GPUs.length !== 1}
              />
            ))}
            <OSInfo os={info.OS} isFlatpak={info.isFlatpak} />
          </>
        )}
      </div>
    </div>
  )
}
