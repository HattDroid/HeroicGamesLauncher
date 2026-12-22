import { ReactNode, useContext, useState } from 'react'
import { SvgButton, InfoTooltip, Icon } from '../basics'
import { TextInputField } from '../fields'
import { ArrowUp, Pencil, Trash2, Plus } from 'lucide-react'
import Button from '../Button'
import classnames from 'classnames'
import ContextProvider from 'frontend/state/ContextProvider'
import { useTranslation } from 'react-i18next'

export interface ColumnProps {
  key: string
  value: string
}

interface FullFillProps {
  key: boolean
  value: boolean
}

interface Props {
  label: string
  info?: ReactNode
  htmlId: string
  header: ColumnProps
  rows: ColumnProps[]
  fullFills?: FullFillProps
  onChange: (values: ColumnProps[]) => void
  inputPlaceHolder?: ColumnProps
  warning?: ReactNode
  afterInput?: ReactNode
  validation?: (key: string, value: string) => [string, string]
  connector?: string
}

const EMPTY_INPUTS = { key: '', value: '' }

export function TableInput({
  label,
  info,
  htmlId,
  header,
  rows,
  fullFills = { key: true, value: true },
  onChange,
  inputPlaceHolder = EMPTY_INPUTS,
  warning,
  afterInput,
  validation,
  connector = ''
}: Props) {
  const { isRTL } = useContext(ContextProvider)
  const { t } = useTranslation()
  const [rowData, setRowData] = useState(rows)
  const [input, setInput] = useState<ColumnProps>(EMPTY_INPUTS)
  const [original, setOriginal] = useState<ColumnProps>(EMPTY_INPUTS)

  const isDirty = input.key !== original.key || input.value !== original.value
  const [keyError, valueError] = validation?.(input.key, input.value) ?? [
    '',
    ''
  ]

  function onKeyInput(key: string) {
    // "NAME=value" pasted into the first field fills both. The value may
    // contain the connector itself.
    const at = connector && !input.value ? key.indexOf(connector) : -1
    setInput(
      at === -1
        ? { ...input, key }
        : { key: key.slice(0, at), value: key.slice(at + connector.length) }
    )
  }

  function saveRows(newRows: ColumnProps[]) {
    setRowData(newRows)
    onChange(newRows)
  }

  function addRow() {
    if (keyError) return
    if ((!input.key && fullFills.key) || (!input.value && fullFills.value)) {
      return
    }

    const exists = rowData.some(({ key }) => key === input.key)
    saveRows(
      exists
        ? rowData.map((row) => (row.key === input.key ? input : row))
        : [...rowData, input]
    )
    setInput(EMPTY_INPUTS)
    setOriginal(EMPTY_INPUTS)
  }

  function editRow({ key, value }: ColumnProps) {
    setInput({ key, value })
    setOriginal({ key, value })
  }

  return (
    <div
      className={classnames(`tableFieldWrapper Field`, {
        isRTL,
        'tableFieldWrapper--noConnector': !connector
      })}
    >
      {label && (
        <label className="settingsSectionTitle" htmlFor={htmlId}>
          {label}
          {info && <InfoTooltip content={info} label={label} />}
        </label>
      )}
      {!!rowData.length && (
        <ul className="tableFieldWrapper__rows">
          {rowData.map((row, key) => (
            <li key={key} className="tableFieldWrapper__row">
              <span className="tableFieldWrapper__key" title={row.key}>
                {row.key}
              </span>
              {connector && (
                <span className="tableFieldWrapper__connector">
                  {connector}
                </span>
              )}
              <span className="tableFieldWrapper__value" title={row.value}>
                {row.value}
              </span>
              <span className="tableFieldWrapper__rowActions">
                <SvgButton
                  className="tableFieldWrapper__editButton"
                  onClick={() => editRow(row)}
                  title={t('two_col_table.edit', 'Edit')}
                >
                  <Icon glyph={Pencil} size="md" />
                </SvgButton>
                <SvgButton
                  className="tableFieldWrapper__deleteButton"
                  onClick={() =>
                    saveRows(rowData.filter((other) => other !== row))
                  }
                  title={t('two_col_table.remove', 'Remove')}
                >
                  <Icon glyph={Trash2} size="md" />
                </SvgButton>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="tableFieldWrapper__add">
        <TextInputField
          label={header.key}
          value={input.key}
          htmlId={`${header.key}-key`}
          placeholder={inputPlaceHolder.key}
          extraClass={keyError ? 'error' : ''}
          title={input.key}
          onChange={onKeyInput}
        />
        {connector && (
          <span className="tableFieldWrapper__connector">{connector}</span>
        )}
        <TextInputField
          label={header.value}
          value={input.value}
          htmlId={`${header.value}-key`}
          placeholder={inputPlaceHolder.value}
          title={input.value}
          onChange={(value) => setInput({ ...input, value })}
        />
        <Button
          variant="ghost"
          aria-label={t('two_col_table.add', 'Add')}
          title={t('two_col_table.add', 'Add')}
          onClick={addRow}
          icon={<Icon glyph={Plus} size="lg" strokeWidth={2.25} />}
        />
      </div>

      {(keyError || valueError) && (
        <p className="tableFieldWrapper__error">{keyError || valueError}</p>
      )}

      {isDirty && !keyError && !valueError && input.key && (
        <p className="tableFieldWrapper__hint">
          {t(
            'two_col_table.save_hint',
            'Changes in this table are not saved automatically. Click the + button'
          )}
          <Icon glyph={ArrowUp} size="sm" />
        </p>
      )}

      {input.value && warning}
      {afterInput}
    </div>
  )
}
