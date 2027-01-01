import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useTrashNotice } from '@/features/undo-trash'
import { errorMessage } from '@/shared/lib/error-message'
import { AskDialog } from '@/shared/ui/ask-dialog'
import { Button } from '@/shared/ui/button'
import { useNotice } from '@/shared/ui/notice'
import { emptyTrash, trashQuery } from '../api/trash'

export function EmptyTrash({ count, focusOutside }: { count: number; focusOutside: () => void }) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const say = useNotice()
  const { refresh } = useTrashNotice()
  const [asking, setAsking] = useState(false)
  const empty = useMutation({
    networkMode: 'always',
    mutationFn: (_asked: number) => emptyTrash(),
    onSuccess: (_, asked) => {
      focusOutside()
      cache.setQueryData(trashQuery.queryKey, { items: [] })
      void refresh()
      say(t('trash.purgedAll', { count: asked }))
    },
    onError: (error) => say(t('trash.notPurged', { why: errorMessage(error) })),
  })
  function ask() {
    setAsking(true)
    void cache.invalidateQueries({ queryKey: trashQuery.queryKey })
  }
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="trash-empty-all"
        aria-disabled={empty.isPending}
        onClick={() => empty.isPending || ask()}
      >
        {t('trash.purgeAll')}
      </Button>
      <AskDialog
        question={
          asking
            ? {
                title: t('trash.purgeAllTitle'),
                lines: [t('trash.purgeAllHelp', { count })],
                yes: t('trash.purge'),
                danger: true,
                done: () => empty.mutate(count),
              }
            : null
        }
        close={() => setAsking(false)}
      />
    </>
  )
}
