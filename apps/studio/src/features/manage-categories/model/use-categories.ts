import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  categoriesKey,
  categoriesQuery,
  createCategory,
  deleteCategory,
  flattenCategories,
  moveCategory,
  renameCategory,
} from '@/entities/category'
import { postsKey } from '@/entities/post'
import type { Category, CategoryTreeNode } from '@/shared/api'

export interface Destination {
  parentId: string | null
  position: number
}

export function useCategories() {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const query = useQuery(categoriesQuery)
  const roots = query.data?.categories ?? []
  const rows = flattenCategories(roots)
  const find = (id: string | null) => rows.find((row) => row.category.id === id)
  const siblings = (parentId: string | null) => (parentId ? (find(parentId)?.category.children ?? []) : roots)
  const mutation = useMutation({
    mutationFn: (action: () => Promise<Category | void>) => action(),
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: categoriesKey }),
        cache.invalidateQueries({ queryKey: postsKey }),
      ])
    },
  })
  function canMove(node: CategoryTreeNode, parentId: string | null) {
    if (parentId && (node.children.length || node.id === parentId || find(parentId)?.category.parent_id !== null))
      return false
    return !siblings(parentId).some((c) => c.id !== node.id && c.name === node.name)
  }
  function move(node: CategoryTreeNode, { parentId, position }: Destination) {
    if (!canMove(node, parentId)) return
    const newPath = [...(find(parentId)?.path ?? []), node.name].join(' › ')
    if (
      node.published &&
      node.parent_id !== parentId &&
      !window.confirm(t('categories.confirmMove', { path: newPath }))
    )
      return
    mutation.mutate(() => moveCategory(node.id, { parent_id: parentId, position }))
  }
  return {
    query,
    roots,
    rows,
    find,
    siblings,
    canMove,
    move,
    mutation,
    create: (name: string, parent: string | null) =>
      mutation.mutateAsync(() => createCategory(name, parent ?? undefined)),
    rename: (id: string, name: string) => mutation.mutateAsync(() => renameCategory(id, name)),
    remove: (id: string) => mutation.mutateAsync(() => deleteCategory(id)),
  }
}
