import { useNavigate, useSearch } from '@tanstack/react-router'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { errorMessage } from '@/shared/lib/error-message'
import { rememberFocus } from '@/shared/lib/remember-focus'
import { useMediaQuery } from '@/shared/lib/use-media-query'
import { useNotice } from '@/shared/ui/notice'
import { chosenInList, isTurnKey, watchReaderPage } from '../lib/watch-reader-page'
import { isView, type Reader, type ReaderView, type Sight } from './reader'
import { useFollow } from './use-follow'

export interface Frame {
  view: ReaderView
  loaded: boolean
}

function nextFrames(frames: Frame[], view: ReaderView): Frame[] {
  const loaded = frames.filter((frame) => frame.loaded)
  if (loaded.some((frame) => frame.view.key === view.key)) return loaded
  if (frames.at(-1)?.view.key === view.key) return frames
  return [...loaded, { view, loaded: false }]
}

export function useReading() {
  const { reader: on = false } = useSearch({ from: '/owner' })
  const navigate = useNavigate()
  const follow = useFollow()
  const say = useNotice()
  const [sight, look] = useState<Sight>(null)
  const [frames, setFrames] = useState<Frame[]>([])
  const wide = useMediaQuery('(min-width: 960px)')
  const [asPhone, setOnPhone] = useState(false)
  const onPhone = wide && asPhone
  const showing = useRef<HTMLIFrameElement>(null)
  const enterAt = useRef<number | null>(null)
  const left = useRef<{ key: string; top: number; restoreFocus?: () => void } | null>(null)
  const backTo = useRef<number | null>(null)
  const shown = on && frames.some((frame) => frame.loaded)

  useEffect(() => {
    if (!on) setFrames([])
    else if (isView(sight)) setFrames((now) => nextFrames(now, sight))
  }, [on, sight])

  useLayoutEffect(() => {
    if (shown || backTo.current === null) return
    window.scrollTo({ top: backTo.current, behavior: 'instant' })
    if (document.activeElement instanceof HTMLIFrameElement) document.activeElement.blur()
    left.current?.restoreFocus?.()
    left.current = null
    backTo.current = null
  }, [shown])

  const turn = useCallback(
    (next: boolean) => {
      const view = isView(sight) ? sight : undefined
      if (next) {
        left.current = { key: view?.key ?? '', top: window.scrollY, restoreFocus: rememberFocus() }
        enterAt.current = window.scrollY
      } else {
        const seen = showing.current?.contentWindow?.scrollY ?? 0
        const before = left.current && left.current.key === view?.key ? left.current.top : 0
        backTo.current = view?.place ? seen : before
      }
      const chosen = next ? {} : chosenInList(showing.current?.contentDocument)
      void navigate({ to: '.', search: (now) => ({ ...now, ...chosen, reader: next || undefined }), replace: true, resetScroll: false })
    },
    [navigate, sight],
  )

  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      if (!isTurnKey(event) || (!on && sight === null)) return
      event.preventDefault()
      if (!document.querySelector('[role="alertdialog"], [role="dialog"]')) turn(!on)
    }
    window.addEventListener('keydown', keyDown)
    return () => window.removeEventListener('keydown', keyDown)
  }, [on, sight, turn])

  function loaded(view: ReaderView, frame: HTMLIFrameElement) {
    const page = frame.contentDocument
    if (page)
      watchReaderPage(page, {
        follow: (place) => void follow(place, chosenInList(page)).catch((error: unknown) => say(errorMessage(error))),
        turnBack: () => turn(false),
        drawer: (open) => frame.toggleAttribute('data-drawer', open),
      })
    const before = frames.find((each) => each.loaded)
    const samePlace = before !== undefined && before.view.place === view.place
    const top = samePlace ? showing.current?.contentWindow?.scrollY : before ? 0 : enterAt.current
    if (view.place && top) frame.contentWindow?.scrollTo({ top, behavior: 'instant' })
    setFrames((now) => (now.at(-1)?.view.key === view.key ? [{ view, loaded: true }] : now))
  }

  const reader = useMemo<Reader>(
    () => ({ on, shown, sight, onPhone, turn, setOnPhone, look }),
    [on, shown, sight, onPhone, turn],
  )
  return {
    reader,
    frames,
    showing,
    loaded,
    openMenu: () => showing.current?.contentDocument?.querySelector<HTMLElement>('[data-drawer-open]')?.click(),
  }
}
