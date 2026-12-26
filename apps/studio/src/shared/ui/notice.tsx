import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import './notice.css'

const READING_MS = 4000
const DECIDING_MS = 7000

interface Notice {
  words: string
  undo?: () => void
}

interface Notices {
  say: (words: string, undo?: () => void) => void
  moveInto: (place: HTMLElement | null) => void
}

const NoticeContext = createContext<Notices>({ say: () => {}, moveInto: () => {} })

export function useNotice() {
  return useContext(NoticeContext).say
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
  const say = useCallback((words: string, undo?: () => void) => {
    setHeld(false)
    setNotice({ words, undo })
  }, [])
  useEffect(() => {
    if (!notice || held) return
    const timer = setTimeout(() => setNotice(null), notice.undo ? DECIDING_MS : READING_MS)
    return () => clearTimeout(timer)
  }, [notice, held])
  const notices = useMemo(() => ({ say, moveInto }), [say])
  return (
    <NoticeContext value={notices}>
      {children}
      {createPortal(
        <div
          aria-live="polite"
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          {notice && (
            <div className="toast">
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
