import type { EditorView } from '@tiptap/pm/view'
import { childrenOf, firstLineIn, insideOf, isItem, isList, type PlacedBlock } from './block-tree'

const NEAR = 8

export function elementOf(view: EditorView, pos: number): HTMLElement | null {
  const element = view.nodeDOM(pos)
  return element instanceof HTMLElement ? element : null
}

export function areaOf(view: EditorView, { pos }: { pos: number }): DOMRect {
  return elementOf(view, pos)?.getBoundingClientRect() ?? new DOMRect()
}

function childNearest(view: EditorView, children: PlacedBlock[], y: number): PlacedBlock | null {
  let low = 0
  let high = children.length - 1
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (areaOf(view, children[middle]).bottom < y) low = middle + 1
    else high = middle
  }
  const below = children[low]
  const above = children[low - 1]
  if (!above) return below ?? null
  return y - areaOf(view, above).bottom < areaOf(view, below).top - y ? above : below
}

export function blockNearest(view: EditorView, y: number): PlacedBlock | null {
  let found = childNearest(view, childrenOf(view.state.doc, 0), y)
  while (found) {
    const inside = insideOf(found)
    if (inside.length === 0) return found
    if (!isList(found.node) && y < areaOf(view, inside[0]).top) return found
    found = childNearest(view, inside, y)
  }
  return null
}

export function blockBeside(view: EditorView, y: number): PlacedBlock | null {
  const { top, bottom } = areaOfAll(view)
  return y < top - NEAR || y > bottom + NEAR ? null : blockNearest(view, y)
}

function areaOfAll(view: EditorView): { top: number; bottom: number } {
  const blocks = childrenOf(view.state.doc, 0)
  return { top: areaOf(view, blocks[0]).top, bottom: areaOf(view, blocks[blocks.length - 1]).bottom }
}

export function ownArea(view: EditorView, block: PlacedBlock): DOMRect {
  const whole = areaOf(view, block)
  if (insideOf(block).length === 0) return whole
  return new DOMRect(whole.left, whole.top, whole.width, areaOf(view, firstLineIn(block)).bottom - whole.top)
}

export function leftEdge(view: EditorView, { pos, node }: PlacedBlock): number {
  const element = elementOf(view, pos)
  const holder = isItem(node) ? element?.parentElement : element
  return holder?.getBoundingClientRect().left ?? 0
}
