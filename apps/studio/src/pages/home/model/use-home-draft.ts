import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { meQuery } from '@/entities/owner'
import type { BlogSettings } from '@/shared/api'
import { useNotice } from '@/shared/ui/notice'
import { blogQuery, updateBlog } from '../api/blog'

type Edits = Partial<BlogSettings>

const draftQuery = queryOptions<Edits>({
  queryKey: ['home-draft'],
  queryFn: () => ({}),
  initialData: {},
  enabled: false,
  staleTime: Infinity,
  gcTime: Infinity,
})

const FIELDS = ['name', 'tagline', 'description', 'github_url', 'threads_url'] as const

export function useHomeDraft() {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const say = useNotice()
  const blog = useQuery(blogQuery)
  const { data: edits = {} } = useQuery(draftQuery)
  const shown = blog.data && { ...blog.data, ...edits }
  const changed = !!shown && FIELDS.some((field) => shown[field] !== blog.data[field])
  const keep = (next: Edits) => cache.setQueryData(draftQuery.queryKey, next)
  const apply = useMutation({
    mutationFn: async () => updateBlog({ ...(await cache.fetchQuery(blogQuery)), ...edits }),
    onSuccess: async (saved) => {
      cache.setQueryData(blogQuery.queryKey, saved)
      keep({})
      say(t('home.applied'))
      await cache.invalidateQueries({ queryKey: meQuery.queryKey })
    },
  })
  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])
  return {
    blog,
    shown,
    changed,
    apply,
    edit(more: Edits) {
      keep({ ...edits, ...more })
      apply.reset()
    },
    reset() {
      keep({})
      apply.reset()
    },
  }
}
