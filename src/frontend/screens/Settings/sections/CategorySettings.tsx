import './index.scss'
import ContextProvider from 'frontend/state/ContextProvider'
import { useContext, useState } from 'react'
import SettingsContext from '../SettingsContext'
import { Box, Divider } from '@mui/material'
import { TextInputField, ToggleSwitch } from 'frontend/components/UI'
import { useTranslation } from 'react-i18next'
import {
  Modal,
  ModalContent,
  ModalFooter,
  ModalHeader
} from 'frontend/components/UI/Modal'
import Button from 'frontend/components/UI/Button'
import Icon from 'frontend/components/UI/Icon'
import { Trash2 } from 'lucide-react'

const CategorySettings = () => {
  const {
    customCategories,
    currentCustomCategories,
    setCurrentCustomCategories
  } = useContext(ContextProvider)
  const { appName, runner } = useContext(SettingsContext)

  const [newCategory, setNewCategory] = useState('')
  const [categoryToDelete, setCategoryToDelete] = useState('')
  const { t } = useTranslation()

  const game = `${appName}_${runner}`
  const categories = customCategories.listCategories()
  const isInCategory = (category: string) =>
    customCategories.list[category].includes(game)
  const name = newCategory.trim()

  const handleSubmit = () => {
    customCategories.addCategory(name)
    customCategories.addToGame(name, game)
    setNewCategory('')
  }

  const handleRemoveCategory = (category: string) => {
    if (currentCustomCategories.join() === category) {
      setCurrentCustomCategories([])
    }
    customCategories.removeCategory(category)
    setCategoryToDelete('')
  }

  return (
    <>
      {categoryToDelete.length > 0 && (
        <Modal
          showCloseButton
          size="sm"
          tone="destructive"
          onClose={() => setCategoryToDelete('')}
        >
          <ModalHeader>{t('category-settings.warning', 'Warning')}</ModalHeader>
          <ModalContent>
            {t(
              'category-settings.delete-question',
              `Proceeding will permanently remove this category and unassign it
            from all games. Continue?`
            )}
          </ModalContent>
          <ModalFooter>
            <Button
              variant="dangerSubtle"
              onClick={() => handleRemoveCategory(categoryToDelete)}
            >
              {t('category-settings.remove-category', 'Remove category')}
            </Button>
            <Button variant="secondary" onClick={() => setCategoryToDelete('')}>
              {t('category-settings.cancel', 'Cancel')}
            </Button>
          </ModalFooter>
        </Modal>
      )}
      <Box sx={{ display: 'flex', gap: 2 }}>
        <TextInputField
          label={t('category-settings.new-category', 'New category')}
          htmlId="new-category-input"
          onChange={setNewCategory}
          value={newCategory}
          maxLength={33}
          extraClass="NewCategoryInput"
        />
        <Button
          size="sm"
          onClick={handleSubmit}
          disabled={!name || categories.includes(name)}
          className="CategorySettings__addButton"
        >
          {t('category-settings.add-new-category', 'Add new category')}
        </Button>
      </Box>
      <Divider sx={{ mt: 4, mb: 4, backgroundColor: 'var(--neutral-04)' }} />
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: 2,
          paddingBottom: 4
        }}
      >
        {categories.map((category) => (
          <Box key={category} sx={{ display: 'flex', gap: 2 }}>
            <ToggleSwitch
              title={category}
              htmlId={`category-checkbox-${category}`}
              value={isInCategory(category)}
              handleChange={() =>
                isInCategory(category)
                  ? customCategories.removeFromGame(category, game)
                  : customCategories.addToGame(category, game)
              }
            />
            <Button
              size="sm"
              variant="dangerSubtle"
              title={t('category-settings.remove-category', 'Remove category')}
              onClick={() => setCategoryToDelete(category)}
              icon={<Icon glyph={Trash2} size="md" />}
            />
          </Box>
        ))}
      </Box>
    </>
  )
}

export default CategorySettings
