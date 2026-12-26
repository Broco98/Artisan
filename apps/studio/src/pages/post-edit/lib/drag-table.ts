import type { Editor } from '@tiptap/core'
import { emptyLinesAtEnd, type Axis, type Size } from './change-table'
import { followPointer } from './follow-pointer'
import { endOf, lineAreas, startOf, tableElements } from './table-area'
import { growTable, pickLine, putLine, tableAt } from './table-lines'

const NEW_LINE: Size = { row: 44, column: 120 }

function ghostOf(table: HTMLTableElement, axis: Axis, index: number): HTMLElement {
  const ghost = document.createElement('div')
  ghost.className = 'block-ghost artisan-editor'
  ghost.inert = true
  const page = document.createElement('div')
  page.className = 'tiptap post-body'
  const copy = table.cloneNode(false) as HTMLTableElement
  const kept = axis === 'row' ? [table.rows[index]] : [...table.rows]
  for (const row of kept) {
    const line = row.cloneNode(false) as HTMLTableRowElement
    const cells = axis === 'row' ? [...row.cells] : [row.cells[index]]
    for (const cell of cells) {
      const { width, height } = cell.getBoundingClientRect()
      const same = cell.cloneNode(true) as HTMLTableCellElement
      same.classList.remove('selectedCell')
      same.style.width = `${width}px`
      same.style.height = `${height}px`
      line.append(same)
    }
    copy.append(line)
  }
  page.append(copy)
  ghost.append(page)
  return ghost
}

export function dragLine(
  pressed: PointerEvent,
  { editor, pos, axis, index, press, ended }: { editor: Editor; pos: number; axis: Axis; index: number; press: () => void; ended: () => void },
) {
  const line = document.createElement('div')
  line.className = 'block-line'
  let ghost: HTMLElement | undefined
  let grabbed = { x: 0, y: 0 }
  let to = index

  followPointer(pressed, {
    press,
    begin: (from) => {
      const elements = tableElements(editor.view, pos)
      if (!elements) return
      pickLine(editor, pos, axis, index)
      const area = lineAreas(elements.table, axis)[index]
      grabbed = { x: from.x - area.left, y: from.y - area.top }
      ghost = ghostOf(elements.table, axis, index)
      document.body.append(ghost, line)
    },
    move: (now) => {
      const elements = tableElements(editor.view, pos)
      if (!ghost || !elements) return
      ghost.style.translate = `${now.x - grabbed.x}px ${now.y - grabbed.y}px`
      const areas = lineAreas(elements.table, axis)
      const place = axis === 'row' ? now.y : now.x
      const before = areas.filter((area) => place > (startOf(area, axis) + endOf(area, axis)) / 2).length
      to = before > index ? before - 1 : before
      line.hidden = to === index
      const edge = before === areas.length ? endOf(areas[before - 1], axis) : startOf(areas[before], axis)
      const { left, top, width, height } = elements.shown
      line.style.cssText =
        axis === 'row'
          ? `top:${edge}px;left:${left}px;width:${width}px`
          : `top:${top}px;left:${edge}px;width:4px;height:${height}px;translate:-50% 0`
    },
    end: (dropped) => {
      ghost?.remove()
      line.remove()
      if (dropped) putLine(editor, pos, axis, index, to)
      ended()
    },
  })
}

function countLines(moved: number, areas: DOMRect[], axis: Axis, removable: number): number {
  if (moved >= 0) return Math.round(moved / NEW_LINE[axis])
  const edge = endOf(areas[areas.length - 1], axis)
  const passed = areas.slice(areas.length - removable).filter((area) => edge + moved < (startOf(area, axis) + endOf(area, axis)) / 2)
  return -passed.length
}

export function dragEdge(
  pressed: PointerEvent,
  { editor, pos, axes, ended }: { editor: Editor; pos: number; axes: Axis[]; ended: () => void },
) {
  const preview = document.createElement('div')
  preview.className = 'table-preview'
  let by: Size = { row: 0, column: 0 }
  let start = { x: 0, y: 0 }

  followPointer(pressed, {
    press: () => {
      growTable(editor, pos, { row: axes.includes('row') ? 1 : 0, column: axes.includes('column') ? 1 : 0 })
      ended()
    },
    begin: (from) => {
      start = { x: from.x + window.scrollX, y: from.y + window.scrollY }
      document.body.append(preview)
    },
    move: (now) => {
      const elements = tableElements(editor.view, pos)
      const table = tableAt(editor, pos)
      if (!elements || !table) return
      const moved: Size = { row: now.y + window.scrollY - start.y, column: now.x + window.scrollX - start.x }
      const size: Size = { row: 0, column: 0 }
      by = { row: 0, column: 0 }
      for (const axis of axes) {
        const areas = lineAreas(elements.table, axis)
        by[axis] = countLines(moved[axis], areas, axis, emptyLinesAtEnd(table, axis))
        const gone = by[axis] < 0 ? areas.slice(by[axis]) : []
        size[axis] = by[axis] * NEW_LINE[axis]
        if (gone.length > 0) size[axis] = startOf(gone[0], axis) - endOf(gone[gone.length - 1], axis)
      }
      const { left, top, width, height } = elements.shown
      preview.style.cssText = `top:${top}px;left:${left}px;width:${width + size.column}px;height:${height + size.row}px`
      preview.dataset.size = `${elements.table.rows[0].cells.length + by.column} × ${elements.table.rows.length + by.row}`
    },
    end: (dropped) => {
      preview.remove()
      if (dropped) growTable(editor, pos, by)
      ended()
    },
  })
}
