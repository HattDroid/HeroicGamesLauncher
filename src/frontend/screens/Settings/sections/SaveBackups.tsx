import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Runner, SaveBackupEntry } from 'common/types'
import { Alert, Button, SettingRow } from 'frontend/components/UI'
import { parseBackupDate, toIntlLocale } from 'common/utils'
import ContextProvider from 'frontend/state/ContextProvider'
import SettingsContext from '../SettingsContext'

interface Props {
  runner: Runner
}

const formatBackupDate = (value: string, locale: string) => {
  const parsed = parseBackupDate(value)
  if (!parsed) {
    return value
  }

  try {
    return new Intl.DateTimeFormat(toIntlLocale(locale), {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(parsed)
  } catch {
    return parsed.toLocaleString()
  }
}

const Backups = ({ runner }: Props) => {
  const { t, i18n } = useTranslation()
  const { appName } = useContext(SettingsContext)
  const { showDialogModal } = useContext(ContextProvider)
  const [backups, setBackups] = useState<SaveBackupEntry[]>([])

  const refresh = () => {
    void window.api
      .getSaveBackups(appName, runner)
      .then(setBackups)
      .catch((error) =>
        window.api.logError(`Could not load save backups: ${error}`)
      )
  }

  const openFolder = () => {
    void window.api
      .getSaveBackupPath(appName)
      .then((path) => window.api.openFolder(path))
      .catch((error) =>
        window.api.logError(`Could not open the backups folder: ${error}`)
      )
  }

  useEffect(() => {
    refresh()
    window.addEventListener('cloud-saves-synced', refresh)
    return () => window.removeEventListener('cloud-saves-synced', refresh)
  }, [appName, runner])

  const restoreErrorMessage = (code?: string) => {
    switch (code) {
      case 'backup-incomplete':
        return t('setting.backups-error-incomplete')
      case 'backup-removed':
        return t('setting.backups-error-removed')
      case 'backup-failed':
        return t('setting.backups-error-failed')
      case 'location-changed':
        return t('setting.backups-error-location')
      default:
        return code ?? ''
    }
  }

  const restore = (backup: SaveBackupEntry) => {
    showDialogModal({
      title: t('setting.backups-restore'),
      message: t('setting.backups-restore-confirm', {
        date: formatBackupDate(backup.createdAt, i18n.language)
      }),
      buttons: [
        {
          text: t('box.yes'),
          onClick: () => {
            void window.api
              .restoreSaveBackup(appName, runner, backup.id)
              .then((result) => {
                if (result.status !== 'done') {
                  window.api.notify({
                    title: t('setting.backups-restore-failed'),
                    body: restoreErrorMessage(result.error)
                  })
                } else if (result.alreadyCurrent) {
                  window.api.notify({
                    title: t('setting.backups-already-current-title'),
                    body: t('setting.backups-already-current-body')
                  })
                } else {
                  window.api.notify({
                    title: t('setting.backups-restored-title'),
                    body: t('setting.backups-restored-body')
                  })
                }
                refresh()
              })
              .catch((error) =>
                window.api.logError(`Could not restore the backup: ${error}`)
              )
          }
        },
        { text: t('box.no') }
      ]
    })
  }

  const describe = ({
    changed,
    deleted,
    location,
    isCurrent
  }: SaveBackupEntry) =>
    [
      t('setting.backups-summary', { changed, deleted }),
      location.split(/[\\/]/).filter(Boolean).pop(),
      isCurrent && t('setting.backups-current')
    ]
      .filter(Boolean)
      .join(' · ')

  return (
    <div>
      <h4>{t('setting.backups')}</h4>
      {backups.length === 0 ? (
        <Alert variant="info">{t('setting.backups-empty')}</Alert>
      ) : (
        <div className="savesBackups__list">
          {backups.map((backup) => (
            <SettingRow
              key={backup.id}
              label={formatBackupDate(backup.createdAt, i18n.language)}
              description={describe(backup)}
            >
              <Button
                variant="secondary"
                size="sm"
                disabled={backup.isCurrent}
                onClick={() => restore(backup)}
              >
                {t('setting.backups-restore-button')}
              </Button>
            </SettingRow>
          ))}
        </div>
      )}
      <div className="savesBackups__actions">
        <Button variant="ghost" size="sm" onClick={openFolder}>
          {t('setting.backups-open-folder')}
        </Button>
      </div>
    </div>
  )
}

export default Backups
