import { api, type LinkPreview, type LinkPreviewRequest } from '@/shared/api'

export async function fetchLinkPreviewOrUrlOnly(url: string): Promise<LinkPreview> {
  const req: LinkPreviewRequest = { url }
  try {
    return await api<LinkPreview>('POST', '/api/link-previews', req)
  } catch {
    return { url }
  }
}
