import i18n from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/error-message'
import { UnreadableImageError } from './shrink-image'

export function imageErrorMessage(error: unknown): string {
  if (error instanceof UnreadableImageError) return i18n.t('image.unreadable')
  return i18n.t('image.failed', { reason: errorMessage(error) })
}
