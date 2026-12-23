import { useTranslation } from 'react-i18next'
import { LoaderCircle, MonitorDown, SkipForward } from 'lucide-react'
import Button from 'frontend/components/UI/Button'
import { Icon, LogPanel } from 'frontend/components/UI'
import { pressable } from 'frontend/helpers/pressable'
import { Panel } from 'frontend/components/UI/layout'
import useInstallerLog from '../useInstallerLog'

type Props = {
  appName: string
  title: string
  handleRunExe: () => void
  onSkip: () => void
  runningSetup: boolean
}

export default function InstallationStep({
  appName,
  title,
  handleRunExe,
  onSkip,
  runningSetup
}: Props) {
  const { t } = useTranslation('gamepage')
  const logContent = useInstallerLog(appName, runningSetup)

  if (runningSetup) {
    return (
      <div className="sideloadInstallation sideloadInstallation--running">
        <div className="sideloadInstallation__status">
          <Icon glyph={LoaderCircle} size="lg" className="lucide-spin" />
          <span>
            {title
              ? t('sideload.install.installing', { title })
              : t('button.running-setup')}
          </span>
        </div>

        <div className="sideloadInstallation__log">
          {logContent ? (
            <LogPanel content={logContent} />
          ) : (
            <span className="sideloadInstallation__logPlaceholder">
              {t('sideload.install.waiting-log')}
            </span>
          )}
        </div>

        <div className="sideloadInstallation__actions">
          <Button
            variant="secondary"
            icon={<Icon glyph={SkipForward} size="md" />}
            onClick={onSkip}
          >
            {t('button.skip-waiting')}
          </Button>
        </div>
      </div>
    )
  }

  const options = [
    {
      glyph: MonitorDown,
      title: t('button.run-installer.title'),
      subtitle: t('button.run-installer.subtitle'),
      onClick: handleRunExe
    },
    {
      glyph: SkipForward,
      title: t('button.skip-installer.title'),
      subtitle: t('button.skip-installer.subtitle'),
      onClick: onSkip
    }
  ]

  return (
    <div className="sideloadInstallation">
      <div className="HorizontalSelector">
        {options.map(({ glyph, title, subtitle, onClick }) => (
          <Panel
            key={title}
            padding="lg"
            className="HorizontalSelector__option"
            {...pressable(onClick)}
          >
            <span className="HorizontalSelector__icon">
              <Icon glyph={glyph} size="xl" />
            </span>
            <span className="HorizontalSelector__title">{title}</span>
            <span className="HorizontalSelector__subtitle">{subtitle}</span>
          </Panel>
        ))}
      </div>
    </div>
  )
}
