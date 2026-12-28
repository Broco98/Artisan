import { queryOptions } from '@tanstack/react-query'
import { api, type BlogSettings, type HomePreview } from '@/shared/api'

export const blogQuery = queryOptions({
  queryKey: ['blog'],
  queryFn: () => api<BlogSettings>('GET', '/api/blog'),
})

export const homePreviewQuery = queryOptions({
  queryKey: ['blog-home'],
  queryFn: () => api<HomePreview>('GET', '/api/blog/home'),
})

export function updateBlog(settings: BlogSettings): Promise<BlogSettings> {
  return api<BlogSettings>('PUT', '/api/blog', settings)
}
