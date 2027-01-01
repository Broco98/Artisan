import { queryOptions } from '@tanstack/react-query'
import { trashKey } from '@/entities/post'
import { api, type TrashList, type TrashedBody } from '@/shared/api'

export const trashQuery = queryOptions({
  queryKey: [...trashKey, 'list'],
  queryFn: () => api<TrashList>('GET', '/api/trash'),
  gcTime: 0,
})

export function trashedBodyQuery(id: string) {
  return queryOptions({
    queryKey: [...trashKey, 'body', id],
    queryFn: () => api<TrashedBody>('GET', `/api/trash/posts/${encodeURIComponent(id)}`),
    gcTime: 0,
  })
}
