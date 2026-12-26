const DRAG_FROM = 4
const EDGE = 72
const FASTEST = 18

export interface Point {
  x: number
  y: number
}

interface Following {
  begin: (from: Point) => void
  move: (now: Point, event: PointerEvent | KeyboardEvent | null) => void
  end: (dropped: boolean) => void
  press?: () => void
}

function scrollSpeed(y: number): number {
  const past = y < EDGE ? y - EDGE : y > window.innerHeight - EDGE ? y - window.innerHeight + EDGE : 0
  return Math.max(-FASTEST, Math.min(FASTEST, past / 3))
}

export function followPointer(pressed: PointerEvent, { begin, move, end, press }: Following) {
  const from = { x: pressed.clientX, y: pressed.clientY }
  const now = { ...from }
  let latest: PointerEvent | KeyboardEvent | null = null
  let dragging = false
  let frame = 0

  function step() {
    const speed = scrollSpeed(now.y)
    if (speed !== 0) window.scrollBy({ top: speed, behavior: 'instant' })
    move(now, latest)
    frame = requestAnimationFrame(step)
  }

  function finish(dropped: boolean) {
    listening.abort()
    cancelAnimationFrame(frame)
    if (!dragging) {
      if (dropped) press?.()
      return
    }
    if (dropped) move(now, latest)
    delete document.documentElement.dataset.dragging
    const swallow = (click: Event) => {
      click.preventDefault()
      click.stopPropagation()
    }
    window.addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', swallow, true))
    end(dropped)
  }

  const listening = new AbortController()
  const { signal } = listening
  window.addEventListener('selectstart', (event) => event.preventDefault(), { signal, capture: true })
  window.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerId !== pressed.pointerId) return
      now.x = event.clientX
      now.y = event.clientY
      latest = event
      if (dragging || Math.hypot(now.x - from.x, now.y - from.y) <= DRAG_FROM) return
      dragging = true
      document.documentElement.dataset.dragging = ''
      begin(from)
      step()
    },
    { signal },
  )
  window.addEventListener('pointerup', (event) => event.pointerId === pressed.pointerId && finish(true), { signal })
  window.addEventListener('pointercancel', () => finish(false), { signal })
  for (const kind of ['keydown', 'keyup'] as const)
    window.addEventListener(
      kind,
      (event) => {
        latest = event
        if (event.key !== 'Escape' || !dragging) return
        event.preventDefault()
        event.stopPropagation()
        finish(false)
      },
      { signal, capture: true },
    )
}
