import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import './notice.css'

const SHOWN_MS = 4000
export const SHOWN_INSTEAD_OF_ASKING_MS = 8000

interface Notice {
  words: string
  undo?: () => void
  shownMs: number
}

interface Notices {
  say: (words: string, undo?: () => void, shownMs?: number) => void
  clear: () => void
  moveInto: (place: HTMLElement | null) => void
}

const NoticeContext = createContext<Notices>({ say: () => {}, clear: () => {}, moveInto: () => {} })

export function useNotice() {
  return useContext(NoticeContext).say
}

export function useClearNotice() {
  return useContext(NoticeContext).clear
}

function tellHeight(toast: HTMLElement | null) {
  if (!toast) return
  const room = document.documentElement.style
  const observer = new ResizeObserver(() => room.setProperty('--notice', `${toast.offsetHeight}px`))
  observer.observe(toast)
  return () => {
    observer.disconnect()
    room.removeProperty('--notice')
  }
}

export function NoticePlace() {
  const { moveInto } = useContext(NoticeContext)
  return <div ref={moveInto} className="notice-place" />
}

export function NoticeProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const [notice, setNotice] = useState<Notice | null>(null)
  const [place, moveInto] = useState<HTMLElement | null>(null)
  const [held, setHeld] = useState(false)
  const say = useCallback((words: string, undo?: () => void, shownMs = SHOWN_MS) => {
    setHeld(false)
    setNotice({ words, undo, shownMs })
  }, [])
  const clear = useCallback(() => setNotice(null), [])
  useEffect(() => {
    if (!notice || held) return
    const timer = setTimeout(() => setNotice(null), notice.shownMs)
    return () => clearTimeout(timer)
  }, [notice, held])
  const notices = useMemo(() => ({ say, clear, moveInto }), [say, clear])
  return (
    <NoticeContext value={notices}>
      {children}
      {createPortal(
        <div
          aria-live="polite"
          onPointerMove={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          {notice && (
            <div ref={tellHeight} className="toast">
              <span>{notice.words}</span>
              {notice.undo && (
                <button
                  type="button"
                  onClick={() => {
                    setNotice(null)
                    notice.undo?.()
                  }}
                >
                  {t('common.undo')}
                </button>
              )}
            </div>
          )}
        </div>,
        place ?? document.body,
      )}
    </NoticeContext>
  )
}
