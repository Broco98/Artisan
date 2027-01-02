import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { categoriesKey } from '@/entities/category'
import { createPost, postQuery, postsKey } from '@/entities/post'
import { errorMessage } from '@/shared/lib/error-message'
import { useNotice } from '@/shared/ui/notice'

const LOOKS = { row: 'write', icon: 'round write', floating: 'write floating' }

export function NewPost({ category, look }: { category?: string; look: keyof typeof LOOKS }) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const navigate = useNavigate()
  const say = useNotice()
  const create = useMutation({
    networkMode: 'always',
    mutationFn: () => createPost(category === 'none' ? undefined : category),
    onSuccess: async (post) => {
      cache.setQueryData(postQuery(post.id).queryKey, post)
      void cache.invalidateQueries({ queryKey: categoriesKey })
      void cache.invalidateQueries({ queryKey: [...postsKey, 'list'] })
      await navigate({ to: '/posts/$postId', params: { postId: post.id }, search: true })
    },
    onError: (error) => say(errorMessage(error)),
  })
  const iconOnly = look === 'icon'
  return (
    <button
      className={LOOKS[look]}
      aria-label={iconOnly ? t('posts.new') : undefined}
      disabled={create.isPending}
      onClick={() => create.mutate()}
    >
      <Plus />
      {!iconOnly && t('posts.new')}
    </button>
  )
}
