import type { CategoryTreeNode } from '@/shared/api'

export interface Goal {
  parentId: string | null
  before: string | null
}

type Tree = CategoryTreeNode[]

export function findIn(tree: Tree, id: string | null): CategoryTreeNode | undefined {
  return tree.flatMap((root) => [root, ...root.children]).find((node) => node.id === id)
}

export function siblingsIn(tree: Tree, parentId: string | null): Tree {
  return parentId === null ? tree : (findIn(tree, parentId)?.children ?? [])
}

export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

export function isNameTaken(tree: Tree, parentId: string | null, name: string, except?: string): boolean {
  return siblingsIn(tree, parentId).some((node) => node.id !== except && node.name === name)
}

export function whereNow(tree: Tree, node: CategoryTreeNode): Goal {
  const near = siblingsIn(tree, node.parent_id)
  return { parentId: node.parent_id, before: near[near.findIndex(({ id }) => id === node.id) + 1]?.id ?? null }
}

export function positionOf(tree: Tree, id: string, { parentId, before }: Goal): number {
  const others = siblingsIn(tree, parentId).filter((node) => node.id !== id)
  const at = others.findIndex((node) => node.id === before)
  return at < 0 ? others.length : at
}

export function isSamePlace(tree: Tree, node: CategoryTreeNode, goal: Goal): boolean {
  const now = whereNow(tree, node)
  return now.parentId === goal.parentId && (now.before === goal.before || goal.before === node.id)
}

export function refusedMove(tree: Tree, node: CategoryTreeNode, parentId: string | null): 'full' | 'taken' | null {
  if (parentId !== null && node.children.length > 0) return 'full'
  return isNameTaken(tree, parentId, node.name, node.id) ? 'taken' : null
}

function insertAt<T>(list: T[], at: number, item: T): T[] {
  return [...list.slice(0, at), item, ...list.slice(at)]
}

function withPosts(root: CategoryTreeNode, child: CategoryTreeNode, sign: 1 | -1): CategoryTreeNode {
  return {
    ...root,
    count: root.count + sign * child.count,
    published: root.published + sign * child.published,
  }
}

export function moved(tree: Tree, id: string, goal: Goal): Tree {
  const node = findIn(tree, id)
  if (!node) return tree
  const position = positionOf(tree, id, goal)
  const placed = { ...node, parent_id: goal.parentId }
  const without = tree
    .filter((root) => root.id !== id)
    .map((root) =>
      root.id === node.parent_id
        ? { ...withPosts(root, node, -1), children: root.children.filter((child) => child.id !== id) }
        : root,
    )
  if (goal.parentId === null) return insertAt(without, position, placed)
  return without.map((root) =>
    root.id === goal.parentId
      ? { ...withPosts(root, node, 1), children: insertAt(root.children, position, placed) }
      : root,
  )
}

export function renamed(tree: Tree, id: string, name: string): Tree {
  return tree.map((root) =>
    root.id === id ? { ...root, name } : { ...root, children: root.children.length ? renamed(root.children, id, name) : root.children },
  )
}

export type Nudge = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'

export function isNudge(key: string): key is Nudge {
  return /^Arrow(Up|Down|Left|Right)$/.test(key)
}

export function nudged(tree: Tree, node: CategoryTreeNode, key: Nudge): Goal | null {
  const parentId = node.parent_id
  const near = siblingsIn(tree, parentId)
  const at = near.findIndex(({ id }) => id === node.id)
  if (key === 'ArrowUp') return at > 0 ? { parentId, before: near[at - 1].id } : null
  if (key === 'ArrowDown') return at < near.length - 1 ? { parentId, before: near[at + 2]?.id ?? null } : null
  if (key === 'ArrowRight') return parentId === null && at > 0 ? { parentId: near[at - 1].id, before: null } : null
  if (parentId === null) return null
  return { parentId: null, before: tree[tree.findIndex(({ id }) => id === parentId) + 1]?.id ?? null }
}
