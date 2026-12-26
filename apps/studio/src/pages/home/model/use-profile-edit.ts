import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { meQuery } from '@/entities/owner'
import { uploadSquareImage } from '@/features/image-upload'
import type { BlogSettings } from '@/shared/api'
import { useNotice } from '@/shared/ui/notice'
import { blogQuery, updateBlog } from '../api/blog'
import { SITES, fullAddress } from './links'

const PICTURE_SIDE = 512

export function useProfileEdit(opened: BlogSettings, saved: () => void) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const say = useNotice()
  const [edits, setEdits] = useState<Partial<BlogSettings>>({})
  const [wrongAddress, setWrongAddress] = useState<string | null>(null)
  const shown = { ...opened, ...edits }
  const changed = (Object.keys(edits) as (keyof BlogSettings)[]).some((field) => edits[field] !== opened[field])

  const picture = useMutation({
    mutationFn: (file: File) => uploadSquareImage(file, PICTURE_SIDE),
    onSuccess: ({ url }) => edit({ picture: url }),
  })
  const apply = useMutation({
    mutationFn: async (ready: Partial<BlogSettings>) =>
      updateBlog({ ...(await cache.fetchQuery(blogQuery)), ...ready }),
    onSuccess: async (blog) => {
      cache.setQueryData(blogQuery.queryKey, blog)
      say(t('home.saved'))
      saved()
      await cache.invalidateQueries({ queryKey: meQuery.queryKey })
    },
  })

  function edit(more: Partial<BlogSettings>) {
    setEdits((now) => ({ ...now, ...more }))
    setWrongAddress(null)
    apply.reset()
  }

  function save() {
    const ready = { ...edits }
    for (const { field } of SITES) {
      const typed = edits[field]
      if (typed === undefined) continue
      const address = fullAddress(typed)
      if (address === null) return setWrongAddress(field)
      ready[field] = address
    }
    apply.mutate(ready)
  }

  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  return { shown, changed, edit, save, apply, picture, wrongAddress }
}
