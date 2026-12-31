import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArchiveRestore } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { categoriesKey } from '@/entities/category'
import { postsKey } from '@/entities/post'
import type { TrashItem } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { formatDateTime } from '@/shared/lib/format'
import { quotedObject, withSubjectParticle } from '@/shared/lib/korean'
import { Button } from '@/shared/ui/button'
import { useNotice } from '@/shared/ui/notice'
import { StudioBar } from '@/widgets/studio-bar'
import { restorePost, trashQuery } from '../api/trash'

export function TrashPage() {
  const { t } = useTranslation()
  const trash = useQuery(trashQuery)
  return (
    <>
      <StudioBar forReader={false} />
      <main className="page flex flex-col gap-4">
        <h1 className="page-title">{t('trash.title')}</h1>
        {trash.isPending ? (
          <p className="text-muted-foreground">{t('common.loading')}</p>
        ) : trash.isLoadingError ? (
          <div role="alert" className="flex flex-col items-start gap-4 text-muted-foreground">
            <p>{errorMessage(trash.error)}</p>
            <Button variant="outline" onClick={() => trash.refetch()}>
              {t('common.retry')}
            </Button>
          </div>
        ) : trash.data.items.length === 0 ? (
          <p className="text-muted-foreground">{t('trash.empty')}</p>
        ) : (
          <ul className="flex flex-col divide-y border-y">
            {trash.data.items.map((item) => (
              <Row key={item.id} item={item} />
            ))}
          </ul>
        )}
      </main>
    </>
  )
}

function Row({ item }: { item: TrashItem }) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const say = useNotice()
  const title = item.title.trim() || t('posts.untitled')
  const restore = useMutation({
    mutationFn: () => restorePost(item.id),
    onSuccess: () => say(t('trash.restored', { what: quotedObject(title) })),
    onError: (error) => say(errorMessage(error, { not_found: t('trash.gone') })),
    onSettled: () =>
      Promise.all([
        cache.invalidateQueries({ queryKey: trashQuery.queryKey }),
        cache.invalidateQueries({ queryKey: postsKey }),
        cache.invalidateQueries({ queryKey: categoriesKey }),
      ]),
  })
  return (
    <li className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-base font-[560] tracking-[-0.02em]">
          {item.title.trim() ? title : <span className="untitled">{title}</span>}
        </h2>
        <p className="text-[13px] text-muted-foreground">
          {t('trash.deleted', { at: formatDateTime(item.deleted_at), who: withSubjectParticle(item.deleted_by) })}
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        aria-label={t('trash.restoreOf', { title })}
        disabled={restore.isPending}
        onClick={() => restore.mutate()}
      >
        <ArchiveRestore />
        {t('trash.restore')}
      </Button>
    </li>
  )
}
