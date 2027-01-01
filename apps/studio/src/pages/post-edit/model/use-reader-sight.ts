import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { previewPost, type Access } from '@/entities/post'
import { usePostSight, useReader, type PostSight } from '@/features/see-as-reader'
import { errorMessage } from '@/shared/lib/error-message'
import { useNotice } from '@/shared/ui/notice'
import type { usePostEditing } from './use-post-editing'

export function useReaderSight(editing: ReturnType<typeof usePostEditing>, access: Access) {
  const { asked, open, close } = useReader()
  const on = asked === 'post'
  const say = useNotice()
  const [seesEdited, setSeesEdited] = useState(false)
  const [justPublished, setJustPublished] = useState(false)
  const { id, number } = editing.serverPost
  const address = access === 'private' ? undefined : `/posts/${number}`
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
  function sight(): PostSight {
    if (editing.uploading || editing.removing) return 'unavailable'
    if (!showsDraft) return { key: `${id} published`, path: address, address }
    if (!preview.data) return 'preparing'
    return { key: `${id} draft ${preview.dataUpdatedAt}`, html: preview.data.page, address }
  }
  usePostSight(sight())
  const failure = preview.isError && !preview.isFetching ? preview.error : null
  useEffect(() => {
    if (!failure) return
    say(errorMessage(failure))
    if (seesEdited) setSeesEdited(false)
    else close()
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
      open('post')
    },
  }
}
