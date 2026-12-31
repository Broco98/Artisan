import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, flattenCategories, hasSlash } from '@/entities/category'
import { useCategories } from '@/features/manage-categories'
import { Picker } from '@/shared/ui/picker'

interface CategoryChoice {
  value: string | null
  onChange: (categoryId: string | null) => void
  className?: string
}

export function CategorySelect({ value, onChange, className }: CategoryChoice) {
  const { t } = useTranslation()
  const { data } = useQuery(categoriesQuery)
  const { create } = useCategories()
  const rows = flattenCategories(data?.categories ?? [])
  const uncategorized = { value: '', name: t('postEdit.category.none') }
  const cannotShowChosenCategoryYet = !data
  return (
    <Picker
      label={t('postEdit.category.label')}
      value={value ?? ''}
      options={[
        uncategorized,
        ...rows.map(({ category, path }) => ({
          value: category.id,
          name: category.name,
          above: path.length > 1 ? `${path[0]} › ` : undefined,
        })),
      ]}
      onChange={(id) => onChange(id || null)}
      disabled={cannotShowChosenCategoryYet}
      className={className}
      creation={{
        label: t('categories.new'),
        nameLabel: t('categories.newLabel'),
        saveLabel: t('categories.create'),
        searchLabel: t('postEdit.category.search'),
        labelOf: (name) => t('postEdit.category.create', { name }),
        problemWith: (name) => (hasSlash(name) ? t('categories.slashInName') : null),
        save: async (name) => onChange((await create(name, null)).id),
      }}
    />
  )
}

export function CategoryPick(choice: CategoryChoice) {
  return <CategorySelect {...choice} className="category-pick" />
}
