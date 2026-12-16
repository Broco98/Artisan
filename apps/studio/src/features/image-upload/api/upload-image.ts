import { api, type UploadedImage } from '@/shared/api'

export function uploadImage(image: Blob): Promise<UploadedImage> {
  const form = new FormData()
  form.append('file', image, 'image')
  return api<UploadedImage>('POST', '/api/images', form)
}
