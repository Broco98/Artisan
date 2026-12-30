import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { useSessionEnded } from '@/entities/owner'
import { versionConflict } from '@/shared/api'
import { useOnline } from '@/shared/lib/use-online'

const RETRY_AFTER_MS = [2000, 5000, 10_000, 30_000]
const UNSAVED: AutosaveStatus[] = ['pending', 'saving', 'error']

export type AutosaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict'

export const SaveBeforeLogout = createContext<RefObject<(() => Promise<boolean>) | null> | null>(null)

export interface AutosaveOptions<Value> {
  save: (value: Value, how: { keepalive: boolean }) => Promise<void>
  idleDelayMs?: number
  blockLogout?: boolean
}

export interface Autosave<Value, Theirs = unknown> {
  status: AutosaveStatus
  waitingForNetwork: boolean
  conflict: Theirs | null
  change: (value: Value) => void
  flush: (how?: { keepalive: boolean }) => Promise<boolean>
  discard: () => void
  overwrite: () => Promise<boolean>
  takeTheirs: () => void
  reportConflict: (theirs: Theirs, mine: Value) => void
}

export function useAutosave<Value, Theirs = unknown>({
  save,
  idleDelayMs = 1000,
  blockLogout = false,
}: AutosaveOptions<Value>): Autosave<Value, Theirs> {
  const saveBeforeLogout = useContext(SaveBeforeLogout)
  const [status, setStatus] = useState<AutosaveStatus>('idle')
  const [conflict, setConflict] = useState<Theirs | null>(null)
  const pausedByConflict = useRef(false)
  const unsaved = useRef<{ value: Value } | null>(null)
  const saveInFlight = useRef<Promise<void> | null>(null)
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const failuresInARow = useRef(0)
  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })

  const flush = useCallback(async ({ keepalive } = { keepalive: false }): Promise<boolean> => {
    clearTimeout(idleTimer.current)
    while (saveInFlight.current) await saveInFlight.current
    if (pausedByConflict.current) return false
    const next = unsaved.current
    if (!next) return true
    unsaved.current = null
    setStatus('saving')
    let saved = false
    const run = (async () => {
      try {
        await saveRef.current(next.value, { keepalive })
        saved = true
        failuresInARow.current = 0
        setStatus(unsaved.current ? 'pending' : 'saved')
      } catch (error) {
        const editedWhileSaving = unsaved.current !== null
        if (!editedWhileSaving) unsaved.current = next
        const theirs = versionConflict<Theirs>(error)
        if (theirs === null) {
          failuresInARow.current += 1
          setStatus('error')
        } else {
          clearTimeout(idleTimer.current)
          pausedByConflict.current = true
          setConflict(theirs)
          setStatus('conflict')
        }
      } finally {
        saveInFlight.current = null
      }
    })()
    saveInFlight.current = run
    await run
    return saved
  }, [])

  useLayoutEffect(() => {
    if (!saveBeforeLogout) return
    saveBeforeLogout.current = async () => !blockLogout && (await flush())
    return () => {
      saveBeforeLogout.current = null
    }
  }, [blockLogout, flush, saveBeforeLogout])

  const sessionEnded = useSessionEnded()
  useEffect(() => {
    if (!sessionEnded) void flush()
  }, [flush, sessionEnded])

  const online = useOnline()
  useEffect(() => {
    if (online) void flush()
  }, [flush, online])

  useEffect(() => {
    if (status !== 'error' || !online || sessionEnded) return
    const wait = RETRY_AFTER_MS[Math.min(failuresInARow.current, RETRY_AFTER_MS.length) - 1]
    const retry = setTimeout(() => void flush(), wait)
    return () => clearTimeout(retry)
  }, [flush, online, sessionEnded, status])

  const change = useCallback(
    (value: Value) => {
      unsaved.current = { value }
      if (pausedByConflict.current) return
      setStatus('pending')
      clearTimeout(idleTimer.current)
      idleTimer.current = setTimeout(() => void flush(), idleDelayMs)
    },
    [idleDelayMs, flush],
  )

  const discard = useCallback(() => {
    clearTimeout(idleTimer.current)
    unsaved.current = null
  }, [])

  const overwrite = useCallback(() => {
    pausedByConflict.current = false
    setConflict(null)
    setStatus(unsaved.current ? 'pending' : 'saved')
    return flush()
  }, [flush])

  const takeTheirs = useCallback(() => {
    clearTimeout(idleTimer.current)
    unsaved.current = null
    pausedByConflict.current = false
    setConflict(null)
    setStatus('saved')
  }, [])

  const reportConflict = useCallback((theirs: Theirs, mine: Value) => {
    clearTimeout(idleTimer.current)
    unsaved.current ??= { value: mine }
    pausedByConflict.current = true
    setConflict(theirs)
    setStatus('conflict')
  }, [])

  useEffect(() => {
    const saveWhenHiddenInCaseTabCloses = () => {
      if (document.visibilityState === 'hidden') void flush({ keepalive: true })
    }
    document.addEventListener('visibilitychange', saveWhenHiddenInCaseTabCloses)
    return () => {
      document.removeEventListener('visibilitychange', saveWhenHiddenInCaseTabCloses)
      void flush()
    }
  }, [flush])

  const waitingForNetwork = !online && UNSAVED.includes(status)
  return { status, waitingForNetwork, conflict, change, flush, discard, overwrite, takeTheirs, reportConflict }
}
