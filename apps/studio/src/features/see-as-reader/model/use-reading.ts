import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { errorMessage } from '@/shared/lib/error-message'
import { rememberFocus } from '@/shared/lib/remember-focus'
import { useNotice } from '@/shared/ui/notice'
import { loadProblem } from '../lib/load-problem'
import { isReaderKey } from '../lib/reader-key'
import { watchBlogPage } from '../lib/watch-blog-page'
import { isPage, type Asked, type PostSight, type Reader, type ReaderPage } from './reader'

declare module '@tanstack/react-router' {
  interface HistoryState {
    readerOpenedHere?: boolean
  }
}

const BLOG_HOME: ReaderPage = { key: 'home', path: '/', address: '/' }
const ANOTHER_DIALOG = '[role="alertdialog"], [role="dialog"]:not(.reader-view)'

function pagesToHold(seen: ReaderPage | null, wanted: ReaderPage | null): ReaderPage[] {
  if (!seen) return wanted ? [wanted] : []
  return !wanted || wanted.key === seen.key ? [seen] : [seen, wanted]
}

export function useReading() {
  const { reader: asked = null } = useSearch({ from: '/owner' })
  const router = useRouter()
  const navigate = useNavigate()
  const say = useNotice()
  const [postSight, setPostSight] = useState<PostSight | null>(null)
  const [elsewhere, setElsewhere] = useState<ReaderPage | null>(null)
  const [seen, setSeen] = useState<ReaderPage | null>(null)
  const [wordsPlace, setWordsPlace] = useState<HTMLElement | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const latest = useRef(asked)
  const visits = useRef(0)
  const workroom = useRef<{ top: number; restoreFocus?: () => void } | null>(null)
  const returned = useRef<{ top: number; href: string } | null>(null)

  const start = asked === 'blog' ? BLOG_HOME : isPage(postSight) ? postSight : null
  const pages = asked ? pagesToHold(seen, elsewhere ?? start) : []
  const shown = asked !== null && seen !== null
  const atPost = asked === 'post' && !seen?.visited

  const open = useCallback(
    (next: Asked) => {
      if (latest.current) return
      latest.current = next
      void navigate({
        to: '.',
        search: (now) => ({ ...now, reader: next }),
        state: (now) => ({ ...now, readerOpenedHere: true }),
        resetScroll: false,
      })
    },
    [navigate],
  )

  const close = useCallback(() => {
    if (!latest.current) return
    latest.current = null
    if (router.history.location.state.readerOpenedHere) router.history.back()
    else void navigate({ to: '.', search: (now) => ({ ...now, reader: undefined }), replace: true, resetScroll: false })
  }, [navigate, router])

  useEffect(() => {
    latest.current = asked
    if (asked) return
    setElsewhere(null)
    setSeen(null)
  }, [asked])

  useLayoutEffect(() => {
    if (shown || !workroom.current) return
    const { top, restoreFocus } = workroom.current
    workroom.current = null
    returned.current = { top, href: router.history.location.href }
    window.scrollTo({ top, behavior: 'instant' })
    restoreFocus?.()
  }, [router, shown])

  useEffect(
    () =>
      router.subscribe('onRendered', ({ toLocation }) => {
        if (returned.current?.href === toLocation.href) window.scrollTo({ top: returned.current.top, behavior: 'instant' })
        returned.current = null
      }),
    [router],
  )

  useLayoutEffect(() => {
    if (shown && !document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')) frame.current?.focus()
  }, [shown, seen])

  useLayoutEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      const leaves = asked !== null && event.key === 'Escape' && !event.defaultPrevented
      if (!leaves && !isReaderKey(event)) return
      if (document.querySelector(ANOTHER_DIALOG)) return
      event.preventDefault()
      if (asked) close()
      else if (postSight !== 'unavailable') open(postSight ? 'post' : 'blog')
    }
    window.addEventListener('keydown', keyDown)
    return () => window.removeEventListener('keydown', keyDown)
  }, [asked, close, open, postSight])

  function go(path: string) {
    visits.current += 1
    setElsewhere({ key: `visit ${visits.current}`, path, address: path, visited: true })
  }

  function loaded(page: ReaderPage, element: HTMLIFrameElement) {
    const problem = loadProblem(element)
    if (problem) {
      say(errorMessage(problem))
      if (elsewhere && seen) setElsewhere(seen.visited ? seen : null)
      else close()
      return
    }
    if (element.contentDocument) watchBlogPage(element.contentDocument, { go, close })
    if (!shown) workroom.current = { top: window.scrollY, restoreFocus: rememberFocus() }
    else if (!elsewhere) element.contentWindow?.scrollTo({ top: frame.current?.contentWindow?.scrollY, behavior: 'instant' })
    setSeen(page)
  }

  const reader = useMemo<Reader>(
    () => ({ asked, postSight, wordsPlace: atPost ? wordsPlace : null, open, close, setPostSight }),
    [asked, atPost, close, open, postSight, wordsPlace],
  )
  return { shown, seen, pages, atPost, frame, loaded, setWordsPlace, reader }
}
