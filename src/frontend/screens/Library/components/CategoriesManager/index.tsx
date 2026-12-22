import { useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import LibraryContext from '../../LibraryContext'
import ContextProvider from 'frontend/state/ContextProvider'
import { Modal, ModalContent, ModalHeader } from 'frontend/components/UI/Modal'
import { Icon, TextInputField } from 'frontend/components/UI'
import Button from 'frontend/components/UI/Button'
import './index.css'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'

function CategoryItem({ name }: { name: string }) {
  const { t } = useTranslation()
  const { customCategories } = useContext(ContextProvider)
  const [mode, setMode] = useState<'rename' | 'remove'>()
  const [newName, setNewName] = useState(name)
  const renaming = mode === 'rename'

  const cancel = () => {
    setMode(undefined)
    setNewName(name)
  }

  return (
    <div className="Category">
      {renaming ? (
        <TextInputField
          htmlId={`edit-${name.replace(' ', '-')}`}
          value={newName}
          onChange={setNewName}
          label={t('categories-manager.rename', 'Rename "{{name}}"', { name })}
        />
      ) : (
        <span>{name}</span>
      )}
      {renaming ? (
        <Button
          size="sm"
          onClick={() => {
            customCategories.renameCategory(name, newName)
            setMode(undefined)
          }}
          title={t(
            'categories-manager.confirm-rename',
            'Confirm rename of "{{oldName}}" as "{{newName}}"',
            { oldName: name, newName }
          )}
          disabled={!newName.trim() || newName === name}
          icon={<Icon glyph={Check} size="md" />}
        />
      ) : (
        <Button
          size="sm"
          variant="dangerSubtle"
          onClick={() =>
            mode ? customCategories.removeCategory(name) : setMode('remove')
          }
          title={
            mode
              ? t(
                  'categories-manager.confirm-remove',
                  'Confirm removal of "{{name}}"',
                  { name }
                )
              : t('categories-manager.remove', 'Remove "{{name}}"', { name })
          }
          icon={<Icon glyph={mode ? Check : Trash2} size="md" />}
        />
      )}
      <Button
        size="sm"
        variant="secondary"
        onClick={() => (mode ? cancel() : setMode('rename'))}
        title={
          renaming
            ? t(
                'categories-manager.cancel-rename',
                'Cancel rename of "{{name}}"',
                { name }
              )
            : mode
              ? t(
                  'categories-manager.cancel-remove',
                  'Cancel removal of "{{name}}"',
                  { name }
                )
              : t('categories-manager.rename', 'Rename "{{name}}"', { name })
        }
        icon={<Icon glyph={mode ? X : Pencil} size="md" />}
      />
    </div>
  )
}

function CategoriesManager() {
  const { t } = useTranslation()
  const { customCategories } = useContext(ContextProvider)

  const { setShowCategories } = useContext(LibraryContext)

  const [newCategoryName, setNewCategoryName] = useState('')


  const addCategory = () => {
    setNewCategoryName('')
    customCategories.addCategory(newCategoryName)
  }

  const categories = customCategories.listCategories()

  return (
    <Modal
      showCloseButton
      size="sm"
      onClose={() => setShowCategories(false)}
      className="CategoriesManager__modal"
    >
      <ModalHeader>
        {t('categories-manager.title', 'Manage categories')}
      </ModalHeader>
      <ModalContent>
        {categories.map((cat) => (
          <CategoryItem key={cat} name={cat} />
        ))}
        {categories.length === 0 &&
          t('categories-manager.no-categories', 'No categories yet.')}
        <hr />
        <TextInputField
          htmlId="new-category-name"
          value={newCategoryName}
          onChange={setNewCategoryName}
          placeholder={t(
            'categories-manager.add-placeholder',
            'Add new category'
          )}
          afterInput={
            <Button
              size="sm"
              onClick={addCategory}
              title={t('categories-manager.add', 'Add')}
              disabled={!newCategoryName.trim()}
              icon={<Icon glyph={Plus} size="md" />}
            />
          }
        />
      </ModalContent>
    </Modal>
  )
}

export default CategoriesManager
