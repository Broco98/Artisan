import { ApiError, type ErrorCode } from '@/shared/api'
import i18n from '@/shared/i18n'

export function errorMessage(error: unknown, overrides: Partial<Record<ErrorCode, string>> = {}): string {
  if (!(error instanceof ApiError)) return i18n.t('common.networkError')
  return overrides[error.code] ?? i18n.t(`error.${error.code}`)
}
