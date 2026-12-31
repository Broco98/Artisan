import { queryOptions } from '@tanstack/react-query'
import { api, type Post, type TrashList } from '@/shared/api'

export const trashQuery = queryOptions({
  queryKey: ['trash'],
  queryFn: () => api<TrashList>('GET', '/api/trash'),
  gcTime: 0,
})

export function restorePost(id: string): Promise<Post> {
  return api<Post>('POST', `/api/trash/posts/${encodeURIComponent(id)}/restore`)
}
