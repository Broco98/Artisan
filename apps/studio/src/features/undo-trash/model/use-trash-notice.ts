import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { categoriesKey } from '@/entities/category'
import { deletePost, postsKey, restorePost, trashKey } from '@/entities/post'
import { ApiError } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { quotedObjectInBrief } from '@/shared/lib/korean'
import { SHOWN_INSTEAD_OF_ASKING_MS, useClearNotice, useNotice } from '@/shared/ui/notice'

type Act = (id: string) => Promise<unknown>

export function useTrashNotice() {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const say = useNotice()
  const clearNotice = useClearNotice()

  function refresh() {
    return Promise.all([
      cache.invalidateQueries({ queryKey: trashKey }),
      cache.invalidateQueries({ queryKey: postsKey }),
      cache.invalidateQueries({ queryKey: categoriesKey }),
    ])
  }

  async function undo(ids: string[], act: Act) {
    clearNotice()
    const unreached: string[] = []
    let problem: unknown
    for (const id of ids) {
      try {
        await act(id)
      } catch (error) {
        problem = error
        if (!(error instanceof ApiError)) unreached.push(id)
      }
    }
    await refresh()
    if (problem === undefined) return say(t('trash.undone'))
    say(
      t('trash.notUndone', { why: errorMessage(problem, { not_found: t('trash.gone') }) }),
      unreached.length > 0 ? () => void undo(unreached, act) : undefined,
    )
  }

  return {
    refresh,
    named: (title: string) => (title.trim() ? quotedObjectInBrief(title.trim()) : t('trash.untitled')),
    sayDeleted: (words: string, ids: string[]) =>
      say(words, () => void undo(ids, restorePost), SHOWN_INSTEAD_OF_ASKING_MS),
    sayRestored: (words: string, id: string) =>
      say(words, () => void undo([id], deletePost), SHOWN_INSTEAD_OF_ASKING_MS),
  }
}
