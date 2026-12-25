import { queryOptions } from '@tanstack/react-query'
import {
  ApiError,
  api,
  type ChangePasswordRequest,
  type Me,
  type PasswordSetupCheckRequest,
  type PasswordSetupStatus,
  type RegisterPasswordRequest,
} from '@/shared/api'

export function passwordSetupStatus(): Promise<PasswordSetupStatus> {
  return api<PasswordSetupStatus>('GET', '/api/password-setup')
}

async function linkIsUsable(code: string): Promise<boolean> {
  const body: PasswordSetupCheckRequest = { code }
  try {
    await api<void>('POST', '/api/password-setup/check', body)
    return true
  } catch (error) {
    if (error instanceof ApiError && error.code === 'setup_link_invalid') return false
    throw error
  }
}

export type PasswordSetupLink = 'missing' | 'usable' | 'unusable'

export const passwordSetupQuery = (code: string) =>
  queryOptions({
    queryKey: ['password-setup', code],
    queryFn: async (): Promise<PasswordSetupStatus & { link: PasswordSetupLink }> => {
      const { registered } = await passwordSetupStatus()
      if (code === '') return { registered, link: 'missing' }
      return { registered, link: (await linkIsUsable(code)) ? 'usable' : 'unusable' }
    },
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

export function registerPassword(request: RegisterPasswordRequest): Promise<Me> {
  return api<Me>('POST', '/api/password-setup', request)
}

export function changePassword(request: ChangePasswordRequest): Promise<void> {
  return api<void>('PUT', '/api/password', request)
}
