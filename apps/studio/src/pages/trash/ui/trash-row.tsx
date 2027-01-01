import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArchiveRestore, TriangleAlert } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { restorePost } from '@/entities/post'
import { useTrashNotice } from '@/features/undo-trash'
import { ApiError, type Post, type TrashItem } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { formatDate, formatDateTime, formatDaysAgo } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { useNotice } from '@/shared/ui/notice'
import { trashQuery, trashedBodyQuery } from '../api/trash'

interface TrashRowProps {
  item: TrashItem
  open: boolean
  flip: () => void
  focusOutside: () => void
}

export function TrashRow({ item, open, flip, focusOutside }: TrashRowProps) {
  const { t } = useTranslation()
  const row = useRef<HTMLLIElement>(null)
  const ids = useId()
  const { restore, problem } = useRestore(item, () => {
    const at = row.current
    if (!at?.contains(document.activeElement)) return
    const neighbor = at.nextElementSibling ?? at.previousElementSibling
    const opener = neighbor?.querySelector('button')
    if (opener) opener.focus({ preventScroll: true })
    else focusOutside()
  })
  const title = item.title.trim()
  const restoreButton = (variant: 'default' | 'outline') => (
    <Button
      variant={variant}
      size="sm"
      aria-label={t('trash.restoreOf', { title: title || t('posts.untitled') })}
      aria-disabled={restore.isPending}
      onClick={() => restore.isPending || restore.mutate()}
    >
      <ArchiveRestore />
      {t('trash.restore')}
    </Button>
  )
  return (
    <li ref={row} data-open={open || undefined}>
      <div className="trash-row">
        <h2>
          <button
            type="button"
            className={title ? undefined : 'untitled'}
            aria-expanded={open}
            aria-controls={open ? `${ids}-reading` : undefined}
            aria-describedby={`${ids}-first ${ids}-facts`}
            onClick={flip}
          >
            {title || t('posts.untitled')}
          </button>
        </h2>
        {!open && item.first_line && (
          <p id={`${ids}-first`} className="trash-first">
            {item.first_line}
          </p>
        )}
        <p id={`${ids}-facts`} className="trash-facts">
          <span>{item.category_path.join(' › ') || t('postEdit.category.none')}</span>
          {item.published_on && <span>{t('trash.publishedBefore')}</span>}
          <time dateTime={item.deleted_at} title={formatDateTime(item.deleted_at)}>
            {t('trash.deletedOn', { when: formatDaysAgo(item.deleted_at) })}
          </time>
        </p>
        {!open && <div className="trash-restore">{restoreButton('outline')}</div>}
      </div>
      {problem && (
        <div className="trash-trouble">
          <TriangleAlert />
          <p role="alert">{restore.isPending ? t('trash.restoring') : t('trash.notRestored', { why: problem })}</p>
          <Button
            variant="secondary"
            size="xs"
            aria-disabled={restore.isPending}
            onClick={() => restore.isPending || restore.mutate()}
          >
            {t('trash.tryAgain')}
          </Button>
        </div>
      )}
      {open && (
        <div id={`${ids}-reading`} className="trash-reading">
          <TrashedBody id={item.id} />
          {item.published_on && (
            <p className="trash-fate">{t('trash.publishedOn', { date: formatDate(item.published_on) })}</p>
          )}
          <div className="trash-doing">{restoreButton('default')}</div>
        </div>
      )}
    </li>
  )
}

function useRestore(item: TrashItem, beforeLeaving: () => void) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const say = useNotice()
  const { refresh, named, sayRestored } = useTrashNotice()
  const [problem, setProblem] = useState<string | null>(null)
  function leaveList() {
    beforeLeaving()
    cache.setQueryData(trashQuery.queryKey, (list) => list && { items: list.items.filter(({ id }) => id !== item.id) })
    void refresh()
  }
  const restore = useMutation({
    networkMode: 'always',
    mutationFn: () => restorePost(item.id),
    onSuccess: (post: Post) => {
      leaveList()
      const where = (post.category_id && item.category_path.join(' › ')) || t('postEdit.category.none')
      sayRestored(t('trash.restored', { what: named(item.title), where }), item.id)
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'not_found') {
        leaveList()
        say(t('trash.gone'))
      } else setProblem(errorMessage(error))
    },
  })
  return { restore, problem }
}

function TrashedBody({ id }: { id: string }) {
  const { t } = useTranslation()
  const body = useQuery(trashedBodyQuery(id))
  if (body.isPending) return <p className="trash-fate">{t('common.loading')}</p>
  if (body.isLoadingError)
    return (
      <div role="alert" className="trash-unread">
        <p>{errorMessage(body.error, { not_found: t('trash.gone') })}</p>
        <Button variant="outline" size="sm" onClick={() => body.refetch()}>
          {t('common.retry')}
        </Button>
      </div>
    )
  const html = body.data.html
  if (html.replaceAll('<p></p>', '').trim() === '') return <p className="trash-fate">{t('trash.noBody')}</p>
  return <div className="post-body" dangerouslySetInnerHTML={{ __html: html }} />
}
