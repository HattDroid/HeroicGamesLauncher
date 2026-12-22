import { useEffect, useRef, useState, useMemo, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import {
  SvgButton,
  TextInputField,
  Button,
  Icon,
  InfoTooltip
} from 'frontend/components/UI'
import { EnviromentVariable } from 'common/types'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import CheckIcon from '@mui/icons-material/Check'
import CloseIcon from '@mui/icons-material/Close'
import {
  ModalContent,
  ModalFooter,
  Modal,
  ModalHeader
} from 'frontend/components/UI/Modal'
import useSetting from 'frontend/hooks/useSetting'
import ContextProvider from 'frontend/state/ContextProvider'
import { Eraser, ListChecks, Plus } from 'lucide-react'
import './EnvVariablesTable.css'

const validateEnvKey = (
  key: string,
  t: (k: string, fallback: string) => string
): string => {
  const trimmedKey = key.trim()
  if (!trimmedKey) {
    return t(
      'options.env_variables.error.empty_key',
      "Variable names can't be empty"
    )
  }
  if (trimmedKey.match(/=/)) {
    return t(
      'options.env_variables.error.equal_sign_in_key',
      `Variable names can't contain the "=" sign`
    )
  }
  if (trimmedKey.match(/ /)) {
    return t(
      'options.env_variables.error.space_in_key',
      `Variable names can't contain spaces`
    )
  }
  return ''
}

interface EnvFieldsProps {
  id: string
  envKey: string
  value: string
  onChange: (key: string, value: string) => void
}

const EnvFields = ({ id, envKey, value, onChange }: EnvFieldsProps) => {
  const { t } = useTranslation()

  return (
    <>
      <TextInputField
        htmlId={`${id}-key`}
        value={envKey}
        onChange={(text) => {
          // NAME=VALUE pasted into the name
          const split = value ? -1 : text.indexOf('=')
          if (split < 0) onChange(text, value)
          else onChange(text.slice(0, split), text.slice(split + 1))
        }}
        placeholder={t('options.advanced.placeHolderKey', 'NAME')}
        aria-label={t('options.advanced.key', 'Variable name')}
      />
      <span className="env-var-connector">=</span>
      <TextInputField
        htmlId={`${id}-value`}
        value={value}
        onChange={(text) => onChange(envKey, text)}
        placeholder={t('options.advanced.placeHolderV', 'VALUE')}
        aria-label={t('options.advanced.value', 'Value')}
      />
    </>
  )
}

interface EnvVariableRowProps {
  env: EnviromentVariable
  onSave: (newKey: string, newValue: string) => string | null
  onRemove: () => void
  onDuplicate: () => void
}

const EnvVariableRow = ({ env, onSave, onRemove, onDuplicate }: EnvVariableRowProps) => {
  const { t } = useTranslation()
  const [isEditing, setIsEditing] = useState(false)
  const [editKey, setEditKey] = useState(env.key)
  const [editValue, setEditValue] = useState(env.value)
  const [error, setError] = useState('')
  const rowRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (isEditing) {
      const input = rowRef.current?.querySelector<HTMLInputElement>(
        '.env-var-edit-fields input'
      )
      input?.focus()
    }
  }, [isEditing])

  const focusEditButton = () => {
    const btn = rowRef.current?.querySelector<HTMLButtonElement>(
      '.env-var-row-actions .svg-button'
    )
    btn?.focus()
  }

  const startEdit = () => {
    setEditKey(env.key)
    setEditValue(env.value)
    setError('')
    setIsEditing(true)
  }

  const cancelEdit = () => {
    setIsEditing(false)
    setError('')
    setTimeout(focusEditButton, 0)
  }

  const saveEdit = () => {
    const validationError = validateEnvKey(editKey, t)
    if (validationError) {
      setError(validationError)
      return
    }
    const saveError = onSave(editKey.trim(), editValue.trim())
    if (saveError) {
      setError(saveError)
      return
    }
    setIsEditing(false)
    setError('')
    setTimeout(focusEditButton, 0)
  }

  return (
    <div ref={rowRef} className="env-var-row">
      {isEditing ? (
        <div className="env-var-edit-fields">
          <EnvFields
            id={`edit-${env.key}`}
            envKey={editKey}
            value={editValue}
            onChange={(key, value) => {
              setEditKey(key)
              setEditValue(value)
              if (key !== editKey) setError(validateEnvKey(key, t))
            }}
          />
        </div>
      ) : (
        <div className="env-var-info">
          <span className="env-var-key" title={env.key}>
            {env.key}
          </span>
          <span className="env-var-connector">=</span>
          <span className="env-var-value" title={env.value}>
            {env.value}
          </span>
        </div>
      )}

      {error && <div className="env-var-error">{error}</div>}

      <div className="env-var-row-actions">
        {isEditing ? (
          <>
            <SvgButton
              onClick={saveEdit}
              title={t('common.save', 'Save')}
              disabled={!editKey.trim()}
            >
              <CheckIcon style={{ color: 'var(--success)' }} fontSize="large" />
            </SvgButton>
            <SvgButton
              onClick={cancelEdit}
              title={t('common.cancel', 'Cancel')}
            >
              <CloseIcon style={{ color: 'var(--danger)' }} fontSize="large" />
            </SvgButton>
          </>
        ) : (
          <>
            <SvgButton onClick={startEdit} title={t('common.edit', 'Edit')}>
              <EditIcon
                style={{ color: 'var(--text-default)' }}
                fontSize="large"
              />
            </SvgButton>
            <SvgButton
              onClick={onDuplicate}
              title={t('common.duplicate', 'Duplicate')}
            >
              <ContentCopyIcon
                style={{ color: 'var(--text-default)' }}
                fontSize="large"
              />
            </SvgButton>
            <SvgButton onClick={onRemove} title={t('common.remove', 'Remove')}>
              <DeleteIcon style={{ color: 'var(--danger)' }} fontSize="large" />
            </SvgButton>
          </>
        )}
      </div>
    </div>
  )
}

interface BulkEditModalProps {
  initialEnvs: EnviromentVariable[]
  onSave: (envs: EnviromentVariable[]) => void
  onCancel: () => void
}

const BulkEditModal = ({
  initialEnvs,
  onSave,
  onCancel
}: BulkEditModalProps) => {
  const { t } = useTranslation()
  const initialText = useMemo(
    () => initialEnvs.map((env) => `${env.key}=${env.value}`).join('\n'),
    [initialEnvs]
  )
  const [currentText, setCurrentText] = useState(initialText)
  const [error, setError] = useState('')

  const handleSave = () => {
    const lines = currentText.split('\n')
    const envMap = new Map<string, string>()

    for (const line of lines) {
      const trimmedLine = line.trim()
      if (!trimmedLine) continue

      if (!trimmedLine.includes('=')) {
        setError(
          t(
            'options.env_variables.bulk_edit_error',
            'Some variables are incorrect. Please check that all lines follow the KEY=VALUE format.'
          )
        )
        return
      }

      const [key, ...rest] = trimmedLine.split('=')
      const trimmedKey = key.trim()
      const trimmedVal = rest.join('=').trim()

      const keyError = validateEnvKey(trimmedKey, t)
      if (keyError) {
        setError(keyError)
        return
      }

      envMap.set(trimmedKey, trimmedVal)
    }

    const newEnvs: EnviromentVariable[] = Array.from(envMap).map(
      ([key, value]) => ({ key, value })
    )
    onSave(newEnvs)
  }

  return (
    <>
      <ModalContent className="bulk-edit-wrapper">
        <textarea
          className="bulk-edit-textarea"
          defaultValue={initialText}
          onChange={(e) => {
            setCurrentText(e.target.value)
            setError('')
          }}
          placeholder="KEY=VALUE"
        />
        {error && <div className="env-var-error">{error}</div>}
      </ModalContent>
      <ModalFooter>
        <Button onClick={handleSave}>{t('common.save', 'Save')}</Button>
        <Button variant="secondary" onClick={onCancel}>
          {t('common.cancel', 'Cancel')}
        </Button>
      </ModalFooter>
    </>
  )
}

interface EnvVariablesTableProps {
  /** Controlled list. Useful outside the Settings screen, e.g. the Add Game modal. */
  environmentOptions?: EnviromentVariable[]
  onEnvironmentOptionsChange?: (
    environmentOptions: EnviromentVariable[]
  ) => void
}

const EnvVariablesTable = ({
  environmentOptions: controlledEnvironmentOptions,
  onEnvironmentOptionsChange
}: EnvVariablesTableProps = {}) => {
  const { t } = useTranslation()
  const { showDialogModal } = useContext(ContextProvider)
  const [settingEnvironmentOptions, setSettingEnvironmentOptions] = useSetting(
    'enviromentOptions',
    []
  )

  const environmentOptions =
    controlledEnvironmentOptions ?? settingEnvironmentOptions
  const setEnvironmentOptions =
    onEnvironmentOptionsChange ?? setSettingEnvironmentOptions

  const [newKey, setNewKey] = useState('')
  const [newValue, setNewValue] = useState('')
  const [formError, setFormError] = useState('')
  const [showBulkEdit, setShowBulkEdit] = useState(false)

  const handleAdd = () => {
    const error = validateEnvKey(newKey, t)
    if (error) {
      setFormError(error)
      return
    }

    const trimmedKey = newKey.trim()
    const trimmedValue = newValue.trim()

    if (environmentOptions.some((env) => env.key === trimmedKey)) {
      setFormError(
        t(
          'options.env_variables.error.duplicate_key',
          'A variable with this name already exists'
        )
      )
      return
    }

    setEnvironmentOptions([
      ...environmentOptions,
      { key: trimmedKey, value: trimmedValue }
    ])
    setNewKey('')
    setNewValue('')
    setFormError('')
  }

  const handleRemove = (index: number) => {
    setEnvironmentOptions(environmentOptions.filter((_, i) => i !== index))
  }

  const handleDuplicate = ({ key, value }: EnviromentVariable) => {
    const isTaken = (name: string) =>
      environmentOptions.some((env) => env.key === name)
    let copy = `${key}_COPY`
    for (let n = 2; isTaken(copy); n++) copy = `${key}_COPY${n}`
    setEnvironmentOptions([...environmentOptions, { key: copy, value }])
  }

  const handleSaveEdit = (
    index: number,
    newKey: string,
    newValue: string
  ): string | null => {
    const duplicateIndex = environmentOptions.findIndex(
      (env, i) => i !== index && env.key === newKey
    )
    if (duplicateIndex >= 0) {
      return t(
        'options.env_variables.error.duplicate_key',
        'A variable with this name already exists'
      )
    }
    const updated = [...environmentOptions]
    updated[index] = { key: newKey, value: newValue }
    setEnvironmentOptions(updated)
    return null
  }

  const handleClearAll = () => {
    showDialogModal({
      title: t('common.warning', 'Warning'),
      message: t(
        'options.env_variables.clear_all_confirm',
        'Are you sure you want to clear all environment variables?'
      ),
      buttons: [
        {
          text: t('common.confirm', 'Confirm'),
          variant: 'dangerSubtle',
          onClick: () => setEnvironmentOptions([])
        },
        {
          text: t('common.cancel', 'Cancel')
        }
      ]
    })
  }

  const envVariablesInfo = (
    <>
      {t(
        'options.env_variables.info',
        'Set environment variables to append to the command.'
      )}
      <br />
      {t(
        'options.env_variables.example',
        'Do NOT include the "=" sign, e.g: for a setting like "MY_FLAG=123", set MY_FLAG in NAME and 123 in VALUE.'
      )}
    </>
  )

  return (
    <div className="env-vars-container">
      {showBulkEdit && (
        <Modal showCloseButton onClose={() => setShowBulkEdit(false)}>
          <ModalHeader>
            {t('options.env_variables.bulk_edit', 'Bulk edit')}
          </ModalHeader>
          <BulkEditModal
            initialEnvs={environmentOptions}
            onCancel={() => setShowBulkEdit(false)}
            onSave={(envs) => {
              setEnvironmentOptions(envs)
              setShowBulkEdit(false)
            }}
          />
        </Modal>
      )}
      <div className="env-vars-header">
        <span className="env-vars-title">
          {t('options.advanced.title', 'Environment variables')}
          <InfoTooltip
            content={envVariablesInfo}
            label={t('options.advanced.title', 'Environment variables')}
          />
        </span>
        <div className="env-vars-actions">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowBulkEdit(true)}
            title={t('options.env_variables.bulk_edit', 'Bulk edit')}
            icon={<Icon glyph={ListChecks} size="md" />}
          />
          <Button
            variant="ghost"
            size="sm"
            className="env-vars-clear"
            onClick={handleClearAll}
            title={t('common.clear_all', 'Clear all')}
            disabled={environmentOptions.length === 0}
            icon={<Icon glyph={Eraser} size="md" />}
          />
        </div>
      </div>

      <div className="env-vars-list">
        {environmentOptions.map((env, index) => (
          <EnvVariableRow
            key={env.key}
            env={env}
            onSave={(newKey, newValue) =>
              handleSaveEdit(index, newKey, newValue)
            }
            onRemove={() => handleRemove(index)}
            onDuplicate={() => handleDuplicate(env)}
          />
        ))}
      </div>

      <div className="env-var-add-section">
        <span className="env-var-add-title">
          {t('options.env_variables.add_new', 'Add new variable')}
        </span>
        <div className="env-var-add-inputs">
          <EnvFields
            id="new-env"
            envKey={newKey}
            value={newValue}
            onChange={(key, value) => {
              setNewKey(key)
              setNewValue(value)
              if (key !== newKey) setFormError(validateEnvKey(key, t))
            }}
          />
          <Button
            variant="ghost"
            onClick={handleAdd}
            disabled={!newKey.trim()}
            title={t('common.add', 'Add')}
            icon={<Icon glyph={Plus} size="lg" strokeWidth={2.25} />}
          />
        </div>
        {formError && <div className="env-var-error">{formError}</div>}
      </div>

      {envVariablesInfo}
    </div>
  )
}

export default EnvVariablesTable
