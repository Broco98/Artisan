import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { previewPost, type Access } from '@/entities/post'
import { useReader, useReaderView } from '@/features/see-as-reader'
import { errorMessage } from '@/shared/lib/error-message'
import { useNotice } from '@/shared/ui/notice'
import type { usePostEditing } from './use-post-editing'

export function useReaderSight(editing: ReturnType<typeof usePostEditing>, access: Access) {
  const { on, turn } = useReader()
  const say = useNotice()
  const [seesEdited, setSeesEdited] = useState(false)
  const [justPublished, setJustPublished] = useState(false)
  const { id, number, version } = editing.serverPost
  const showsDraft = access === 'private' || (access === 'changed' && seesEdited)
  const draft = editing.snapshot()
  const preview = useQuery({
    queryKey: ['post-preview', id, on && showsDraft ? draft : null],
    queryFn: () =>
      previewPost(id, { title: draft.title, body: draft.body, cover: draft.cover, category_id: draft.categoryId }),
    enabled: on && showsDraft,
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  })
  const page = preview.data?.page
  useReaderView(
    editing.uploading
      ? null
      : !showsDraft
        ? { key: `${id} ${access} ${version}`, path: `/posts/${number}`, place: id }
        : page
          ? { key: `${id} draft ${preview.dataUpdatedAt}`, page, place: id }
          : 'preparing',
  )
  const failure = preview.isError && !preview.isFetching ? preview.error : null
  useEffect(() => {
    if (!failure) return
    say(errorMessage(failure))
    turn(false)
  }, [failure])
  useEffect(() => {
    if (on) return
    setSeesEdited(false)
    setJustPublished(false)
  }, [on])
  return {
    seesEdited,
    setSeesEdited,
    justPublished,
    showPublished() {
      setSeesEdited(false)
      setJustPublished(true)
      if (!on) turn(true)
    },
  }
}
