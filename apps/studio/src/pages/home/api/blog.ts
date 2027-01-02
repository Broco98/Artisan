import { queryOptions } from '@tanstack/react-query'
import { api, type BlogSettings, type ProfilePreview } from '@/shared/api'

export const blogQuery = queryOptions({
  queryKey: ['blog'],
  queryFn: () => api<BlogSettings>('GET', '/api/blog'),
})

export const profilePreviewQuery = queryOptions({
  queryKey: ['blog-profile'],
  queryFn: () => api<ProfilePreview>('GET', '/api/blog/profile'),
})

export function updateBlog(settings: BlogSettings): Promise<BlogSettings> {
  return api<BlogSettings>('PUT', '/api/blog', settings)
}
