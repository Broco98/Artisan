import { useNavigate, useSearch } from '@tanstack/react-router'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { hasSlash } from '@/entities/category'
import type { CategoryTreeNode } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { quotedObject } from '@/shared/lib/korean'
import { useClearNotice, useNotice } from '@/shared/ui/notice'
import { findIn, isNameTaken, isSamePlace, refusedMove, whereNow, type Goal } from './tree'
import { useCategories } from './use-categories'

export function useCategoryEdits() {
  const { t } = useTranslation()
  const say = useNotice()
  const clearNotice = useClearNotice()
  const latest = useRef<Promise<unknown> | null>(null)
  const navigate = useNavigate()
  const { category: looking } = useSearch({ strict: false })
  const categories = useCategories()
  const { treeNow } = categories

  async function tell(change: Promise<unknown>, words: string, undo?: () => Promise<unknown>) {
    latest.current = change
    clearNotice()
    try {
      await change
    } catch (error) {
      say(errorMessage(error))
      return false
    }
    if (latest.current === change)
      say(words, undo && (() => void undo().catch((error: unknown) => say(errorMessage(error)))))
    return true
  }

  function wordsFor(node: CategoryTreeNode, words: string) {
    return node.published > 0 ? t('categories.changedOnBlog', { words }) : words
  }

  function takenWords(name: string, parentId: string | null, except?: string): string | null {
    const tree = treeNow()
    if (!isNameTaken(tree, parentId, name, except)) return null
    const parent = findIn(tree, parentId)
    return parent ? t('categories.takenInside', { parent: parent.name }) : t('categories.takenAtRoot')
  }

  function problemWithName(name: string, parentId: string | null, except?: string): string | null {
    return hasSlash(name) ? t('categories.slashInName') : takenWords(name, parentId, except)
  }

  function refusal(id: string, parentId: string | null): string | null {
    const tree = treeNow()
    const node = findIn(tree, id)
    const refused = node && refusedMove(tree, node, parentId)
    if (!refused) return null
    return refused === 'full' ? t('categories.hasChildren') : takenWords(node.name, parentId, id)
  }

  return {
    ...categories,
    problemWithName,
    refusal,
    async add(name: string, parentId: string | null) {
      const made = categories.create(name, parentId)
      await tell(made, t('categories.made', { what: quotedObject(name) }), async () =>
        categories.remove((await made).id),
      )
    },
    rename(node: CategoryTreeNode, name: string) {
      return tell(
        categories.rename(node.id, name),
        wordsFor(node, t('categories.renamed')),
        () => categories.rename(node.id, node.name),
      )
    },
    move(id: string, goal: Goal) {
      const tree = treeNow()
      const node = findIn(tree, id)
      if (!node || isSamePlace(tree, node, goal)) return
      const refused = refusal(id, goal.parentId)
      if (refused) return say(refused)
      const back = whereNow(tree, node)
      const what = quotedObject(node.name)
      const parent = goal.parentId === back.parentId ? undefined : findIn(tree, goal.parentId)
      void tell(
        categories.move(id, goal),
        wordsFor(
          node,
          parent ? t('categories.movedInside', { what, parent: parent.name }) : t('categories.moved', { what }),
        ),
        () => categories.move(id, back),
      )
    },
    async remove(node: CategoryTreeNode) {
      const done = await tell(categories.remove(node.id), t('categories.removed', { what: quotedObject(node.name) }))
      if (done && looking === node.id)
        await navigate({ to: '/posts', search: (now) => ({ ...now, category: undefined }) })
    },
  }
}
