import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useAutosave, type Autosave, type AutosaveStatus } from '../model/use-autosave'

type ListPath = '/cards' | '/posts'

export function SaveStatus({ status, text }: { status: AutosaveStatus; text: string | null }) {
  const failed = status === 'error' || status === 'conflict'
  return (
    <span role="status" className={'mx-2 min-w-0 truncate text-[13px] ' + (failed ? 'text-destructive' : 'text-muted-foreground')}>
      {text}
    </span>
  )
}

export function useReload<T>(initial: T): { value: T; key: number; load: (theirs: T) => void } {
  const [loaded, setLoaded] = useState<{ value: T; count: number } | null>(null)
  return {
    value: loaded ? loaded.value : initial,
    key: loaded?.count ?? 0,
    load: (theirs) => setLoaded((prev) => ({ value: theirs, count: (prev?.count ?? 0) + 1 })),
  }
}

export function useSavingAutosave<Draft, Saved>(
  save: (value: Draft, how: { keepalive: boolean }) => Promise<Saved | null>,
  onSaved: (saved: Saved) => void,
  options: { blockLogout?: boolean } = {},
): Autosave<Draft, Saved> {
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: ({ value, keepalive }: { value: Draft; keepalive: boolean }) => save(value, { keepalive }),
    onSuccess: (saved) => {
      if (saved !== null) onSaved(saved)
    },
  })
  return useAutosave<Draft, Saved>({
    ...options,
    save: async (value, how) => {
      await mutation.mutateAsync({ value, ...how })
    },
  })
}

export function useRemoveThenLeave({
  remove,
  queryKey,
  listKey,
  to,
  onLeft,
  onError,
}: {
  remove: () => Promise<void>
  queryKey: () => QueryKey
  listKey: QueryKey
  to: ListPath
  onLeft?: () => void
  onError?: (error: Error) => void
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    networkMode: 'always',
    mutationFn: remove,
    onError,
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: queryKey() })
      await queryClient.invalidateQueries({ queryKey: listKey })
      await navigate({ to })
      onLeft?.()
    },
  })
}
