import type { PointerEvent, RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { CategoryTreeNode } from '@/shared/api'
import type { useCategoryEdits } from '../model/use-category-edits'
import { dragCategory } from './drag-category'

export function useCategoryDrag(
  { treeNow, refusal, move }: ReturnType<typeof useCategoryEdits>,
  list: RefObject<HTMLElement | null>,
  unfold: (id: string) => void,
) {
  const { t } = useTranslation()
  return (event: PointerEvent, node: CategoryTreeNode) => {
    const scroller = list.current?.closest<HTMLElement>('[data-drag-scroll]')
    if (!list.current || !scroller) return
    dragCategory(event, {
      id: node.id,
      list: list.current,
      scroller,
      tree: treeNow,
      refusal: (parentId) => refusal(node.id, parentId),
      words: {
        inside: (name) => t('categories.drop.inside', { name }),
        above: (name) => t('categories.drop.above', { name }),
        lastInside: (name) => t('categories.drop.lastInside', { name }),
        last: t('categories.drop.last'),
        stay: t('categories.drop.stay'),
      },
      unfold,
      drop: (goal) => {
        if (goal.parentId) unfold(goal.parentId)
        move(node.id, goal)
      },
    })
  }
}
