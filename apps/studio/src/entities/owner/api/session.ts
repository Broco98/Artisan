import { queryOptions } from '@tanstack/react-query'
import { api, isUnauthorized, type LoginRequest, type Me } from '@/shared/api'

export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: () => api<Me>('GET', '/api/me'),
  retry: false,
  staleTime: 5 * 60 * 1000,
})

export function logIn(password: string): Promise<Me> {
  const body: LoginRequest = { password }
  return api<Me>('POST', '/api/session', body, { sessionMayBeOver: true })
}

export async function logOut(): Promise<void> {
  try {
    await api<void>('DELETE', '/api/session', undefined, { sessionMayBeOver: true })
  } catch (error) {
    if (!isUnauthorized(error)) throw error
  }
}

export function logOutEverywhere(): Promise<void> {
  return api<void>('DELETE', '/api/sessions')
}
