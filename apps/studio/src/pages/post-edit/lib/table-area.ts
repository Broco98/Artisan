import type { EditorView } from '@tiptap/pm/view'
import { elementOf } from './block-area'
import { blocksIn } from './block-tree'
import type { Axis } from './change-table'

const NEAR = 26

export interface Spot {
  table: number
  row: number
  column: number
}

interface TableElements {
  table: HTMLTableElement
  shown: DOMRect
}

export function tableElements(view: EditorView, pos: number): TableElements | null {
  const element = elementOf(view, pos)
  const table = element instanceof HTMLTableElement ? element : element?.querySelector('table')
  if (!table) return null
  const whole = table.getBoundingClientRect()
  const frame = (table.closest('.tableWrapper') ?? table).getBoundingClientRect()
  const left = Math.max(whole.left, frame.left)
  return { table, shown: new DOMRect(left, whole.top, Math.min(whole.right, frame.right) - left, whole.height) }
}

export function lineAreas(table: HTMLTableElement, axis: Axis): DOMRect[] {
  const lines = axis === 'row' ? [...table.rows] : [...table.rows[0].cells]
  return lines.map((line) => line.getBoundingClientRect())
}

export const startOf = (area: DOMRect, axis: Axis) => (axis === 'row' ? area.top : area.left)
export const endOf = (area: DOMRect, axis: Axis) => (axis === 'row' ? area.bottom : area.right)

function lineNearest(table: HTMLTableElement, axis: Axis, place: number): number {
  const areas = lineAreas(table, axis)
  const found = areas.findIndex((area) => place < endOf(area, axis))
  return found === -1 ? areas.length - 1 : found
}

export function spotNear(view: EditorView, { clientX: x, clientY: y }: MouseEvent): Spot | null {
  for (const { pos, node } of blocksIn(view.state.doc)) {
    if (node.type.name !== 'table') continue
    const elements = tableElements(view, pos)
    if (!elements) continue
    const { table, shown } = elements
    if (y < shown.top - NEAR || y > shown.bottom + NEAR || x < shown.left - NEAR || x > shown.right + NEAR) continue
    return { table: pos, row: lineNearest(table, 'row', y), column: lineNearest(table, 'column', x) }
  }
  return null
}
