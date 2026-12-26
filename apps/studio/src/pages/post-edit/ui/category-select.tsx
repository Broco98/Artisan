import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, categoryPath, flattenCategories } from '@/entities/category'
import { SelectBox } from '@/shared/ui/select-box'

interface CategoryChoice {
  value: string | null
  onChange: (categoryId: string | null) => void
}

function useCategorySelect({ value, onChange }: CategoryChoice) {
  const { t } = useTranslation()
  const categories = useQuery(categoriesQuery)
  const rows = flattenCategories(categories.data?.categories ?? [])
  const cannotShowChosenCategoryYet = !categories.data
  const select: ComponentProps<'select'> = {
    'aria-label': t('postEdit.category.label'),
    disabled: cannotShowChosenCategoryYet,
    value: value ?? '',
    onChange: (event) => onChange(event.target.value || null),
    children: (
      <>
        <option value="">{t('postEdit.category.none')}</option>
        {rows.map(({ category, path }) => (
          <option key={category.id} value={category.id}>
            {path.join(' › ')}
          </option>
        ))}
      </>
    ),
  }
  return { select, path: categoryPath(rows, value) ?? t('postEdit.category.none') }
}

export function CategorySelect(choice: CategoryChoice) {
  return <SelectBox {...useCategorySelect(choice).select} />
}

export function CategoryPick(choice: CategoryChoice) {
  const { select, path } = useCategorySelect(choice)
  return (
    <span className="category-pick" title={path}>
      <span className="name" aria-hidden="true">
        {path}
      </span>
      <ChevronDown />
      <select {...select} />
    </span>
  )
}
