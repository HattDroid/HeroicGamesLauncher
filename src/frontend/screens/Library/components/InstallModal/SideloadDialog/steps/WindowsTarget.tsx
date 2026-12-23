import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Folder } from 'lucide-react'
import { Icon, SelectField } from 'frontend/components/UI'
import { TextInputWithIconField } from 'frontend/components/UI/fields'

import type { StoreApp } from 'common/types'

const FILTERS = [
  {
    name: 'Programs, scripts and shortcuts',
    extensions: ['exe', 'bat', 'cmd', 'lnk', 'url', 'msi']
  },
  { name: 'All', extensions: ['*'] }
]

interface Props {
  target: string
  setTarget: (target: string) => void
  /** Called with a title that fits what was picked */
  suggestTitle: (title: string) => void
}

/** What a game is started with: a file, a link or a Microsoft Store app */
export default function WindowsTarget({
  target,
  setTarget,
  suggestTitle
}: Props) {
  const { t } = useTranslation('gamepage')
  const [apps, setApps] = useState<StoreApp[]>([])

  useEffect(() => {
    window.api
      .getStoreApps()
      .then(setApps)
      .catch((error) => window.api.logError(`${error}`))
  }, [])

  const pickFile = async () => {
    const path = await window.api.openDialog({
      buttonLabel: t('box.select.button'),
      properties: ['openFile'],
      title: t('box.sideload.exe'),
      filters: FILTERS
    })
    if (!path) return
    setTarget(path)
    suggestTitle(path.replace(/^.*[\\/]/, '').replace(/\.\w+$/, ''))
  }

  return (
    <>
      <TextInputWithIconField
        htmlId="sideload-target"
        label={t('sideload.info.target')}
        placeholder={t('sideload.placeholder.target')}
        value={target}
        onChange={setTarget}
        icon={<Icon glyph={Folder} size="md" />}
        onIconClick={() => void pickFile()}
      />
      {!!apps.length && (
        <SelectField
          htmlId="sideload-store-app"
          label={t('sideload.info.store-app')}
          value={apps.some(({ id }) => id === target) ? target : ''}
          onChange={(event) => {
            const app = apps.find(({ id }) => id === event.target.value)
            setTarget(app?.id ?? '')
            if (app) suggestTitle(app.name)
          }}
        >
          <option value="">{t('sideload.placeholder.store-app')}</option>
          {apps.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectField>
      )}
    </>
  )
}
