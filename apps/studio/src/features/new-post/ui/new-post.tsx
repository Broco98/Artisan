import type { ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { categoriesKey } from '@/entities/category'
import { createPost, postQuery, postsKey } from '@/entities/post'
import { errorMessage } from '@/shared/lib/error-message'

export function NewPost({
  category,
  children,
  className = 'new',
}: {
  category?: string
  children: ReactNode
  className?: string
}) {
  const cache = useQueryClient()
  const navigate = useNavigate()
  const create = useMutation({
    mutationFn: () => createPost(category === 'none' ? undefined : category),
    onSuccess: async (post) => {
      cache.setQueryData(postQuery(post.id).queryKey, post)
      void cache.invalidateQueries({ queryKey: categoriesKey })
      void cache.invalidateQueries({ queryKey: [...postsKey, 'list'] })
      await navigate({ to: '/posts/$postId', params: { postId: post.id }, search: true })
    },
  })
  return (
    <>
      <button className={className} disabled={create.isPending} onClick={() => create.mutate()}>
        {children}
      </button>
      {create.isError && <p role="alert">{errorMessage(create.error)}</p>}
    </>
  )
}
