import type { CategoryTreeNode } from '@/shared/api'
import { findIn, siblingsIn, type Goal } from '../model/tree'

const DRAG_FROM = 4
const DEPTH = 22
const EDGE = 44
const FAR = 60
const FASTEST = 14
const UNFOLD_AFTER_MS = 600

interface Aim extends Goal {
  into?: HTMLElement
  line?: { y: number; level: number }
}

interface Dragging {
  id: string
  list: HTMLElement
  scroller: HTMLElement
  tree: () => CategoryTreeNode[]
  refusal: (parentId: string | null) => string | null
  words: { inside: (parent: string) => string; above: (next: string) => string; last: string; lastInside: (parent: string) => string; stay: string }
  unfold: (id: string) => void
  drop: (goal: Goal) => void
}

const rowId = (row: HTMLElement) => row.dataset.row ?? ''

function aim({ x, y, startX, rows, tree, id }: { x: number; y: number; startX: number; rows: HTMLElement[]; tree: CategoryTreeNode[]; id: string }): Aim | null {
  const moving = findIn(tree, id)
  const homeOf = (each: string) => findIn(tree, each)?.parent_id ?? null
  const others = rows.filter((row) => rowId(row) !== id && homeOf(rowId(row)) !== id)
  const row = others.find((each) => y < each.getBoundingClientRect().bottom) ?? others.at(-1)
  if (!moving || !row) return null
  const box = row.getBoundingClientRect()
  const share = (y - box.top) / box.height
  const over = rowId(row)
  const parentId = homeOf(over)
  const full = moving.children.length > 0
  const shownIn = (owner: string) => others.filter((each) => homeOf(rowId(each)) === owner)
  const after = (list: CategoryTreeNode[], one: string) => {
    const rest = list.filter((node) => node.id !== id)
    return rest[rest.findIndex((node) => node.id === one) + 1]?.id ?? null
  }
  if (parentId === null) {
    const inside = shownIn(over)
    if (share < 0.3) return { parentId, before: over, line: { y: box.top, level: 0 } }
    if (share < 0.7 && !full) return { parentId: over, before: null, into: row }
    if (inside.length > 0 && !full) return { parentId: over, before: rowId(inside[0]), line: { y: box.bottom, level: 1 } }
    const last = inside.at(-1) ?? row
    return { parentId, before: after(tree, over), line: { y: last.getBoundingClientRect().bottom, level: 0 } }
  }
  const last = shownIn(parentId).at(-1) ?? row
  const depth = moving.parent_id === null ? 0 : 1
  const leaving = last === row && share > 0.5 && depth + (x - startX) / DEPTH < 0.5
  if (full || leaving)
    return { parentId: null, before: after(tree, parentId), line: { y: last.getBoundingClientRect().bottom, level: 0 } }
  if (share < 0.5) return { parentId, before: over, line: { y: box.top, level: 1 } }
  return { parentId, before: after(siblingsIn(tree, parentId), over), line: { y: box.bottom, level: 1 } }
}

function scrollSpeed(y: number, { top, bottom }: DOMRect): number {
  const past = y < top + EDGE ? y - top - EDGE : y > bottom - EDGE ? y - bottom + EDGE : 0
  return Math.max(-FASTEST, Math.min(FASTEST, past / 3))
}

export function dragCategory(
  pressed: { clientX: number; clientY: number },
  { id, list, scroller, tree, refusal, words, unfold, drop }: Dragging,
) {
  const start = { x: pressed.clientX, y: pressed.clientY }
  const point = { ...start }
  const ghost = document.createElement('div')
  const name = document.createElement('b')
  const goalWords = document.createElement('span')
  const line = document.createElement('div')
  ghost.className = 'category-ghost'
  line.className = 'category-line'
  ghost.append(name, goalWords)
  let dragging = false
  let goal: Aim | null = null
  let refused: string | null = null
  let waitingFor = ''
  let timer = 0
  let frame = 0

  const rowsNow = () => [...list.querySelectorAll<HTMLElement>('[data-row]')]

  function begin() {
    dragging = true
    document.documentElement.dataset.dragging = ''
    name.textContent = findIn(tree(), id)?.name ?? ''
    document.body.append(ghost, line)
    window.getSelection()?.removeAllRanges()
    step()
  }

  function describe({ parentId, before, into }: Aim): string {
    const parent = findIn(tree(), parentId)
    if (into && parent) return words.inside(parent.name)
    const next = findIn(tree(), before)
    if (next) return words.above(next.name)
    return parent ? words.lastInside(parent.name) : words.last
  }

  function drawLine(box: DOMRect) {
    line.hidden = !goal?.line || refused !== null || goal.line.y < box.top || goal.line.y > box.bottom
    if (!goal?.line) return
    const area = list.getBoundingClientRect()
    const shift = goal.line.level * DEPTH + 8
    line.style.top = `${goal.line.y}px`
    line.style.left = `${area.left + shift}px`
    line.style.width = `${area.width - shift - 8}px`
  }

  function step() {
    const box = scroller.getBoundingClientRect()
    scroller.scrollTop += scrollSpeed(point.y, box)
    const rows = rowsNow()
    const own = rows.find((row) => rowId(row) === id)
    if (!own) return finish(false)
    own.dataset.lifted = ''
    const kept = own.getBoundingClientRect()
    const outside =
      point.x < box.left - FAR || point.x > box.right + FAR || point.y < box.top - FAR || point.y > box.bottom + FAR
    const home = point.y >= kept.top && point.y <= kept.bottom && Math.abs(point.x - start.x) < DEPTH / 2
    goal = outside || home ? null : aim({ ...point, startX: start.x, rows, tree: tree(), id })
    refused = goal && refusal(goal.parentId)
    for (const row of rows) row.toggleAttribute('data-into', row === goal?.into && refused === null)
    drawLine(box)
    ghost.toggleAttribute('data-refused', refused !== null)
    goalWords.textContent = refused ?? (goal ? describe(goal) : words.stay)
    const left = Math.min(point.x + 14, window.innerWidth - ghost.offsetWidth - 8)
    const top = Math.min(point.y + 12, window.innerHeight - ghost.offsetHeight - 8)
    ghost.style.translate = `${left}px ${top}px`
    const hovered = goal?.into && refused === null ? rowId(goal.into) : ''
    if (hovered !== waitingFor) {
      clearTimeout(timer)
      waitingFor = hovered
      if (hovered) timer = window.setTimeout(() => unfold(hovered), UNFOLD_AFTER_MS)
    }
    frame = requestAnimationFrame(step)
  }

  function finish(dropped: boolean) {
    listening.abort()
    if (!dragging) return
    dragging = false
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    ghost.remove()
    line.remove()
    delete document.documentElement.dataset.dragging
    for (const row of rowsNow()) {
      delete row.dataset.lifted
      delete row.dataset.into
    }
    const swallow = (click: Event) => {
      click.preventDefault()
      click.stopPropagation()
    }
    window.addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', swallow, true))
    if (dropped && goal && refused === null) drop({ parentId: goal.parentId, before: goal.before })
  }

  const listening = new AbortController()
  const { signal } = listening
  window.addEventListener(
    'pointermove',
    (event) => {
      point.x = event.clientX
      point.y = event.clientY
      if (!dragging && Math.hypot(point.x - start.x, point.y - start.y) > DRAG_FROM) begin()
    },
    { signal },
  )
  window.addEventListener('pointerup', () => finish(true), { signal })
  window.addEventListener('pointercancel', () => finish(false), { signal })
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !dragging) return
      event.preventDefault()
      event.stopPropagation()
      finish(false)
    },
    { signal, capture: true },
  )
}
