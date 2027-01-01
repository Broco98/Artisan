import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import {
  api,
  type ApiOptions,
  type Post,
  type PostList,
  type PostPreview,
  type PreviewPostRequest,
  type PublishRequest,
  type UpdatePostRequest,
} from '@/shared/api'

export const postsKey = ['posts'] as const

export const trashKey = ['trash'] as const

export interface ListOptions {
  category?: string
  oldest?: boolean
  show?: 'public' | 'private'
  q?: string
}

export function postsQuery(options: ListOptions = {}) {
  return infiniteQueryOptions({
    queryKey: [...postsKey, 'list', options],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ page: String(pageParam) })
      if (options.category === 'none') params.set('uncategorized', 'true')
      else if (options.category) params.set('category', options.category)
      if (options.oldest) params.set('oldest', 'true')
      if (options.show) params.set('public', String(options.show === 'public'))
      if (options.q) params.set('q', options.q)
      return api<PostList>('GET', '/api/posts?' + params)
    },
    getNextPageParam: (last, pages) => (last.has_more ? pages.length + 1 : undefined),
  })
}

export function previewPost(id: string, draft: PreviewPostRequest): Promise<PostPreview> {
  return api<PostPreview>('POST', `/api/posts/${encodeURIComponent(id)}/preview`, draft)
}

export function postQuery(id: string) {
  return queryOptions({
    queryKey: [...postsKey, 'one', id],
    queryFn: () => api<Post>('GET', `/api/posts/${encodeURIComponent(id)}`),
    retry: false,
  })
}

export function postByNumber(number: number): Promise<Post> {
  return api<Post>('GET', `/api/posts/numbered/${number}`)
}

export function createPost(category?: string): Promise<Post> {
  return api<Post>('POST', category ? '/api/posts?category=' + encodeURIComponent(category) : '/api/posts')
}

export function updatePost(id: string, req: UpdatePostRequest, options?: ApiOptions): Promise<Post> {
  return api<Post>('PUT', `/api/posts/${encodeURIComponent(id)}`, req, options)
}

export function publishPost(id: string, req: PublishRequest): Promise<Post> {
  return api<Post>('POST', `/api/posts/${encodeURIComponent(id)}/publish`, req)
}

export function unpublishPost(id: string): Promise<Post> {
  return api<Post>('POST', `/api/posts/${encodeURIComponent(id)}/unpublish`)
}

export function postAddress(publicUrl: string, number: number): string {
  return `${publicUrl}/posts/${number}`
}

export const coverPresetsQuery = queryOptions({
  queryKey: ['cover-presets'],
  queryFn: () => api<string[]>('GET', '/api/posts/covers'),
  staleTime: Infinity,
})

export function deletePost(id: string): Promise<void> {
  return api<void>('DELETE', `/api/posts/${encodeURIComponent(id)}`)
}

export function restorePost(id: string): Promise<Post> {
  return api<Post>('POST', `/api/trash/posts/${encodeURIComponent(id)}/restore`)
}
