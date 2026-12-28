import type { QueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { whenSessionEnds, type Me } from '@/shared/api'
import { meQuery } from '../api/session'

let ended = false
const listeners = new Set<() => void>()

function setEnded(next: boolean) {
  if (ended === next) return
  ended = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

whenSessionEnds(() => setEnded(true))

export function useSessionEnded(): boolean {
  return useSyncExternalStore(subscribe, () => ended)
}

export function resumeSession(queryClient: QueryClient, me: Me) {
  queryClient.setQueryData(meQuery.queryKey, me)
  setEnded(false)
  void queryClient.invalidateQueries({ predicate: (query) => query.state.status === 'error' })
}
