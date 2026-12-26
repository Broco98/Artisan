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
import { moved, positionOf, renamed, type Goal } from './tree'

const ONE_AT_A_TIME = { id: 'categories' }
const CHANGING_CATEGORIES = ['change-categories']

interface Change {
  send: () => Promise<Category | void>
  ahead?: (tree: CategoryTreeNode[]) => CategoryTreeNode[]
}

export function useCategories() {
  const cache = useQueryClient()
  const query = useQuery(categoriesQuery)
  const roots = query.data?.categories ?? []
  const mutation = useMutation({
    mutationKey: CHANGING_CATEGORIES,
    scope: ONE_AT_A_TIME,
    mutationFn: ({ send }: Change) => send(),
    onMutate: async ({ ahead }) => {
      if (!ahead) return
      await cache.cancelQueries({ queryKey: categoriesKey })
      cache.setQueryData(categoriesQuery.queryKey, (tree) => tree && { ...tree, categories: ahead(tree.categories) })
    },
    onSettled: async () => {
      const isLast = cache.isMutating({ mutationKey: CHANGING_CATEGORIES }) === 1
      if (!isLast) return
      await Promise.all([
        cache.invalidateQueries({ queryKey: categoriesKey }),
        cache.invalidateQueries({ queryKey: postsKey }),
      ])
    },
  })
  const treeNow = () => cache.getQueryData(categoriesQuery.queryKey)?.categories ?? []
  return {
    query,
    roots,
    rows: flattenCategories(roots),
    treeNow,
    mutation,
    create: (name: string, parent: string | null) =>
      mutation.mutateAsync({ send: () => createCategory(name, parent ?? undefined) }) as Promise<Category>,
    rename: (id: string, name: string) =>
      mutation.mutateAsync({ send: () => renameCategory(id, name), ahead: (tree) => renamed(tree, id, name) }),
    move: (id: string, goal: Goal) => {
      const position = positionOf(treeNow(), id, goal)
      return mutation.mutateAsync({
        send: () => moveCategory(id, { parent_id: goal.parentId, position }),
        ahead: (tree) => moved(tree, id, goal),
      })
    },
    remove: (id: string) => mutation.mutateAsync({ send: () => deleteCategory(id) }),
  }
}
