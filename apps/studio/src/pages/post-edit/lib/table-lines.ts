import type { Editor } from '@tiptap/core'
import { TableMap, isInTable, selectedRect } from '@tiptap/pm/tables'
import { undoneAtOnce } from './block-keys'
import {
  chooseLine,
  clearLine,
  deleteLine,
  duplicateLine,
  insertLine,
  moveLine,
  resizeTable,
  toggleHead,
  type Axis,
  type Size,
} from './change-table'
import type { Spot } from './table-area'

export type LineAction = 'insertBefore' | 'insertAfter' | 'duplicate' | 'clear' | 'delete' | 'toggleHead'

export function tableAt(editor: Editor, pos: number) {
  const node = editor.state.doc.nodeAt(pos)
  if (node?.type.name !== 'table') return null
  return TableMap.get(node).map.length === node.children.reduce((count, row) => count + row.childCount, 0) ? node : null
}

export function spotAtCursor(editor: Editor): Spot | null {
  if (!isInTable(editor.state)) return null
  const { tableStart, top, left } = selectedRect(editor.state)
  return { table: tableStart - 1, row: top, column: left }
}

export function pickLine(editor: Editor, pos: number, axis: Axis, index: number) {
  const { tr } = editor.state
  chooseLine(tr, pos, axis, index)
  editor.view.dispatch(tr)
  editor.view.focus()
}

export function changeLine(editor: Editor, pos: number, axis: Axis, index: number, action: LineAction) {
  if (!tableAt(editor, pos)) return
  const { tr } = editor.state
  if (action === 'insertBefore') insertLine(tr, pos, axis, index)
  if (action === 'insertAfter') insertLine(tr, pos, axis, index + 1)
  if (action === 'duplicate') duplicateLine(tr, pos, axis, index)
  if (action === 'clear') clearLine(tr, pos, axis, index)
  if (action === 'delete') deleteLine(tr, pos, axis, index)
  if (action === 'toggleHead') toggleHead(tr, pos, axis)
  undoneAtOnce(editor, tr)
  editor.view.focus()
}

export function changeLineAtCursor(editor: Editor, axis: Axis, action: LineAction) {
  const spot = spotAtCursor(editor)
  if (spot) changeLine(editor, spot.table, axis, action === 'toggleHead' ? 0 : spot[axis], action)
}

export function putLine(editor: Editor, pos: number, axis: Axis, from: number, to: number) {
  if (from === to || !tableAt(editor, pos)) return
  const { tr } = editor.state
  moveLine(tr, pos, axis, from, to)
  undoneAtOnce(editor, tr)
}

export function growTable(editor: Editor, pos: number, by: Size) {
  if ((by.row === 0 && by.column === 0) || !tableAt(editor, pos)) return
  const { tr } = editor.state
  resizeTable(tr, pos, by)
  undoneAtOnce(editor, tr)
  editor.view.focus()
}
