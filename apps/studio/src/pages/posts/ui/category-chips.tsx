import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, categoryTrail } from '@/entities/category'
import type { CategoryTreeNode } from '@/shared/api'

type Shown = 'public' | 'private' | undefined

interface Chip {
  id: string | undefined
  name: string
  count: number
}

function countShown({ count, published }: { count: number; published: number }, show: Shown): number {
  if (show === 'public') return published
  return show === 'private' ? count - published : count
}

export function CategoryChips({ category, show }: { category: string | undefined; show: Shown }) {
  const { t } = useTranslation()
  const { data: tree } = useQuery(categoriesQuery)
  const row = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const current = row.current?.querySelector<HTMLElement>('[aria-current]')
    if (row.current && current)
      row.current.scrollLeft = current.offsetLeft - (row.current.clientWidth - current.offsetWidth) / 2
  }, [category, tree])
  if (!tree || tree.categories.length === 0) return null

  const chip = (node: CategoryTreeNode): Chip => ({ id: node.id, name: node.name, count: countShown(node, show) })
  const [top] = category ? categoryTrail(tree.categories, category) : []
  const branch = top && top.children.length > 0 ? top : undefined
  const published = tree.categories.reduce((sum, node) => sum + node.published, 0)
  const uncategorized = {
    id: 'none',
    name: t('postEdit.category.none'),
    count: countShown({ count: tree.uncategorized, published: 0 }, show),
  }
  const chips: Chip[] = branch
    ? [{ ...chip(branch), name: t('posts.chips.all') }, ...branch.children.map(chip)]
    : [
        { id: undefined, name: t('posts.chips.all'), count: countShown({ count: tree.total, published }, show) },
        ...tree.categories.map(chip),
        ...(category === 'none' || (tree.uncategorized > 0 && show !== 'public') ? [uncategorized] : []),
      ]
  return (
    <nav ref={row} className="posts-chips" aria-label={t('posts.chips.label')}>
      {chips.map(({ id, name, count }) => (
        <Link
          key={id ?? 'all'}
          to="/posts"
          search={(now) => ({ ...now, category: id })}
          activeOptions={{ exact: true }}
          title={name}
        >
          <span className="name">{name}</span>
          <span className="count">{count}</span>
        </Link>
      ))}
    </nav>
  )
}
