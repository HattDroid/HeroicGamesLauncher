import { useState } from 'react'

import { HelpItem } from 'frontend/types'
import { useTranslation } from 'react-i18next'

interface Props {
  items: Record<string, HelpItem>
}

export default function Help({ items }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        className={`HelpButton ${open ? 'open' : ''}`}
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore, this feature is new and not yet typed
        popovertarget="help_content"
        onClick={() => setOpen(!open)}
        title={open ? t('help.button.close') : t('help.button.open')}
      >
        ?
      </button>
      <div
        className={`HelpContent ${open ? 'open' : ''}`}
        id="help_content"
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore, this feature is new and not yet typed
        popover="manual"
      >
        {Object.entries(items).map(([key, { title, content }]) => (
          <details key={key}>
            <summary>{title}</summary>
            {content}
          </details>
        ))}
      </div>
    </>
  )
}
