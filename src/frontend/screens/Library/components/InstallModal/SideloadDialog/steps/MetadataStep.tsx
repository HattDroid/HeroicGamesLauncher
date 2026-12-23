import { TextInputField } from 'frontend/components/UI'
import { useTranslation } from 'react-i18next'
import { removeSpecialcharacters } from 'common/utils'

type Props = {
  title: string
  setTitle: (val: string) => void
  platformSelection: React.ReactNode
}

export default function MetadataStep({
  title,
  setTitle,
  platformSelection
}: Props) {
  const { t } = useTranslation('gamepage')

  return (
    <div className="sideloadMetadataForm">
      <TextInputField
        label={t('sideload.info.title')}
        placeholder={t('sideload.placeholder.title')}
        onChange={(value) => setTitle(removeSpecialcharacters(value))}
        htmlId="sideload-title"
        value={title}
        maxLength={40}
      />
      {platformSelection}
    </div>
  )
}
