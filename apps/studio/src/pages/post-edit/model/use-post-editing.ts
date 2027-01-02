import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useBlocker } from '@tanstack/react-router'
import type { JSONContent } from '@tiptap/core'
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesKey, categoriesQuery, flattenCategories } from '@/entities/category'
import { deletePost, postQuery, postsKey, publishPost, unpublishPost, updatePost } from '@/entities/post'
import { useRemoveThenLeave, useSavingAutosave } from '@/features/autosave'
import { useTrashNotice } from '@/features/undo-trash'
import { ApiError, versionConflict, type Post } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { useNotice } from '@/shared/ui/notice'

class SaveFailed extends Error {}

function isAlreadyPrivate(unpublishError: unknown): boolean {
  return unpublishError instanceof ApiError && unpublishError.code === 'validation'
}

function isBlank({ title, body, cover }: Pick<Draft, 'title' | 'body' | 'cover'>): boolean {
  const blocks = body.content ?? []
  return title === '' && !cover && blocks.every((block) => block.type === 'paragraph' && !block.content?.length)
}

export interface Draft {
  cover: string | null
  title: string
  body: JSONContent
  categoryId: string | null
}

export function usePostEditing(initialPost: Post, onLoad: (post: Post) => void) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const say = useNotice()
  const { named, sayDeleted } = useTrashNotice()
  const [title, setTitle] = useState(initialPost.title)
  const [categoryId, setCategoryId] = useState(initialPost.category_id)
  const [cover, setCover] = useState(initialPost.cover)
  const draft = useRef<Draft>({
    cover: initialPost.cover,
    title: initialPost.title,
    body: initialPost.body as JSONContent,
    categoryId: initialPost.category_id,
  })
  const [blank, setBlank] = useState(() => isBlank(draft.current))
  const version = useRef(initialPost.version)
  const [serverPost, setServerPost] = useState(initialPost)
  const [uploads, setUploads] = useState(0)
  const uploading = uploads > 0
  const trackUpload = useCallback(() => {
    setUploads((count) => count + 1)
    return () => setUploads((count) => count - 1)
  }, [])

  function received(saved: Post) {
    version.current = saved.version
    setServerPost(saved)
    queryClient.setQueryData(postQuery(initialPost.id).queryKey, saved)
    void queryClient.invalidateQueries({ queryKey: categoriesKey })
    void queryClient.invalidateQueries({ queryKey: [...postsKey, 'list'] })
  }

  const autosave = useSavingAutosave<Draft, Post>(
    (value, { keepalive }) =>
      updatePost(
        initialPost.id,
        {
          cover: value.cover,
          title: value.title,
          body: value.body,
          category_id: value.categoryId,
          version: version.current,
        },
        { keepalive },
      ),
    received,
    { blockLogout: uploading },
  )

  const [needCategory, setNeedCategory] = useState(false)
  const publish = useMutation({
    networkMode: 'always',
    mutationFn: () =>
      autosave.flushThen(async (saved) => {
        if (!saved) throw new SaveFailed()
        try {
          received(await publishPost(initialPost.id, { version: version.current }))
        } catch (error) {
          const theirs = versionConflict<Post>(error)
          if (theirs) autosave.reportConflict(theirs, draft.current)
          throw error
        }
      }),
  })

  function startPublish(published: () => void) {
    unpublish.reset()
    if (draft.current.categoryId === null) {
      setNeedCategory(true)
      return
    }
    setNeedCategory(false)
    publish.mutate(undefined, { onSuccess: published })
  }

  const unpublishing = useRef(false)
  const unpublish = useMutation({
    networkMode: 'always',
    mutationFn: () =>
      autosave.flushThen(async () => {
        const hidden = await unpublishPost(initialPost.id)
        if (hidden.version === version.current) received(hidden)
        else autosave.reportConflict(hidden, draft.current)
      }),
    onError: (error) => {
      if (!isAlreadyPrivate(error)) return
      setServerPost((post) => ({ ...post, state: 'private' }))
      if (autosave.conflict) autosave.reportConflict({ ...autosave.conflict, state: 'private' }, draft.current)
    },
    onSettled: () => {
      unpublishing.current = false
    },
  })

  function startUnpublish() {
    if (unpublishing.current) return
    unpublishing.current = true
    publish.reset()
    setNeedCategory(false)
    unpublish.mutate()
  }

  const deleted = useRef(false)
  const remove = useRemoveThenLeave({
    remove: async () => {
      if (!(await autosave.flush())) throw new SaveFailed()
      await deletePost(initialPost.id)
      deleted.current = true
      await queryClient.invalidateQueries({ queryKey: categoriesKey })
    },
    queryKey: () => postQuery(initialPost.id).queryKey,
    listKey: [...postsKey, 'list'],
    to: '/posts',
    onLeft: () => sayDeleted(t('trash.deleted', { what: named(draft.current.title) }), [initialPost.id]),
    onError: (error) => say(error instanceof SaveFailed ? t('postEdit.delete.saveFailed') : errorMessage(error)),
  })

  function startRemove() {
    if (uploading) say(t('postEdit.delete.uploading'))
    else remove.mutate()
  }

  function change(part: Partial<Draft>) {
    draft.current = { ...draft.current, ...part }
    setBlank(isBlank(draft.current))
    autosave.change(draft.current)
  }

  function changeCover(cover: string | null) {
    setCover(cover)
    change({ cover })
  }

  function changeTitle(title: string) {
    setTitle(title)
    change({ title })
  }

  function changeCategory(id: string | null) {
    setCategoryId(id)
    if (id !== null) setNeedCategory(false)
    change({ categoryId: id })
  }

  function changeBody(body: JSONContent) {
    change({ body })
  }

  async function overwrite(theirs: Post) {
    publish.reset()
    received(theirs)
    const mine = draft.current.categoryId
    const myCategoryWasDeletedElsewhere =
      mine !== null && mine !== theirs.category_id && (await isDeletedCategory(mine))
    if (myCategoryWasDeletedElsewhere) {
      changeCategory(theirs.category_id)
    }
    await autosave.overwrite()
  }

  async function isDeletedCategory(id: string): Promise<boolean> {
    try {
      const tree = await queryClient.fetchQuery({ ...categoriesQuery, staleTime: 0 })
      return !flattenCategories(tree.categories).some(({ category }) => category.id === id)
    } catch {
      return false
    }
  }

  function load(theirs: Post) {
    autosave.takeTheirs()
    received(theirs)
    onLoad(theirs)
  }

  const trouble = remove.isPending
    ? null
    : autosave.waitingForNetwork
      ? t('postEdit.save.offline')
      : autosave.status === 'error' || autosave.status === 'conflict'
        ? t(`postEdit.save.${autosave.status}`)
        : null
  const working = remove.isPending
    ? t('postEdit.delete.deleting')
    : autosave.status === 'pending' || autosave.status === 'saving'
      ? t('postEdit.save.saving')
      : null
  const publishProblem = needCategory
    ? t('postEdit.publish.needCategory')
    : !publish.isError
      ? null
      : publish.error instanceof SaveFailed
        ? t('postEdit.publish.saveFailed')
        : errorMessage(publish.error)
  const unpublishProblem = unpublish.isError ? errorMessage(unpublish.error) : null

  useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (next.pathname === current.pathname) return false
      if (next.pathname === '/login' || deleted.current) return false
      if (uploading || publish.isPending || unpublish.isPending || remove.isPending) return true
      const saved = await autosave.flush()
      if (!saved) say(t('postEdit.save.stay'))
      return !saved
    },
    enableBeforeUnload:
      uploading ||
      autosave.status === 'pending' ||
      autosave.status === 'saving' ||
      autosave.status === 'error' ||
      !!autosave.conflict,
  })
  return {
    title,
    cover,
    categoryId,
    autosave,
    publish,
    unpublish,
    removing: remove.isPending,
    serverPost: autosave.conflict
      ? { ...serverPost, state: autosave.conflict.state, number: autosave.conflict.number }
      : serverPost,
    uploading,
    trackUpload,
    changeTitle,
    changeCategory,
    changeBody,
    changeCover,
    load,
    overwrite,
    startPublish,
    startUnpublish,
    startRemove,
    blank,
    trouble,
    working,
    publishProblem,
    unpublishProblem,
    snapshot: () => draft.current,
  }
}
