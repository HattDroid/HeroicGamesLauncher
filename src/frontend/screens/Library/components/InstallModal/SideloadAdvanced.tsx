import { Wrench } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { EnviromentVariable } from 'common/types'
import { Icon, TextInputField } from 'frontend/components/UI'
import Button from 'frontend/components/UI/Button'
import EnvVariablesTable from 'frontend/screens/Settings/components/EnvVariablesTable'

type Props = {
  canRunWinetricks: boolean
  onOpenWinetricks: () => void
  environmentOptions: EnviromentVariable[]
  onEnvironmentOptionsChange: (environmentOptions: EnviromentVariable[]) => void
  umuGameId: string
  onUmuGameIdChange: (umuGameId: string) => void
  showUmuOptions: boolean
}

export default function SideloadAdvanced({
  canRunWinetricks,
  onOpenWinetricks,
  environmentOptions,
  onEnvironmentOptionsChange,
  umuGameId,
  onUmuGameIdChange,
  showUmuOptions
}: Props) {
  const { t } = useTranslation('gamepage')

  return (
    <details className="sideloadAdvanced">
      <summary className="sideloadAdvanced__summary">
        {t('sideload.advanced.title')}
      </summary>
      <p className="sideloadAdvanced__hint">{t('sideload.advanced.hint')}</p>

      <div className="sideloadAdvanced__winetricks">
        <span className="sideloadAdvanced__winetricksText">
          {t('sideload.advanced.winetricks-description')}
        </span>
        <Button
          variant="secondary"
          icon={<Icon glyph={Wrench} size="sm" />}
          onClick={onOpenWinetricks}
          disabled={!canRunWinetricks}
        >
          {t('sideload.advanced.winetricks')}
        </Button>
      </div>

      {showUmuOptions && (
        <TextInputField
          htmlId="sideload-umu-game-id"
          label={t('sideload.advanced.umu-id')}
          placeholder={t('sideload.advanced.umu-placeholder')}
          value={umuGameId}
          onChange={onUmuGameIdChange}
          info={t('sideload.advanced.umu-info')}
        />
      )}

      <EnvVariablesTable
        environmentOptions={environmentOptions}
        onEnvironmentOptionsChange={onEnvironmentOptionsChange}
      />
    </details>
  )
}
