import { queryOptions } from '@tanstack/react-query'
import { api, type Category, type CategoryTree, type CategoryTreeNode, type MoveCategoryRequest } from '@/shared/api'

export const MAX_CATEGORY_DEPTH = 2

export const categoriesKey = ['categories'] as const

export const categoriesQuery = queryOptions({
  queryKey: categoriesKey,
  queryFn: () => api<CategoryTree>('GET', '/api/categories'),
})

export function hasSlash(name: string): boolean {
  return name.includes('/')
}

export function createCategory(name: string, parentId?: string): Promise<Category> {
  return api<Category>('POST', '/api/categories', { name, parent_id: parentId ?? null })
}

export function renameCategory(id: string, name: string): Promise<Category> {
  return api<Category>('PATCH', `/api/categories/${encodeURIComponent(id)}`, { name })
}

export function deleteCategory(id: string): Promise<void> {
  return api<void>('DELETE', `/api/categories/${encodeURIComponent(id)}`)
}

export function flattenCategories(
  nodes: CategoryTreeNode[],
  parents: string[] = [],
): { category: CategoryTreeNode; path: string[] }[] {
  return nodes.flatMap((category) => {
    const path = [...parents, category.name]
    return [{ category, path }, ...flattenCategories(category.children, path)]
  })
}

export function categoryTrail(nodes: CategoryTreeNode[], id: string): CategoryTreeNode[] {
  for (const node of nodes) {
    if (node.id === id) return [node]
    const below = categoryTrail(node.children, id)
    if (below.length > 0) return [node, ...below]
  }
  return []
}

export function categoryPath(rows: ReturnType<typeof flattenCategories>, categoryId: string | null) {
  return rows.find(({ category }) => category.id === categoryId)?.path.join(' › ')
}

export function moveCategory(id: string, move: MoveCategoryRequest) {
  return api<void>('PATCH', '/api/categories/' + encodeURIComponent(id) + '/move', move)
}
