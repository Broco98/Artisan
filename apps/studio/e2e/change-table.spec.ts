import { expect, test } from '@playwright/test'
import { getSchema } from '@tiptap/core'
import { TableKit } from '@tiptap/extension-table'
import type { Node } from '@tiptap/pm/model'
import { EditorState } from '@tiptap/pm/state'
import { TableMap } from '@tiptap/pm/tables'
import StarterKit from '@tiptap/starter-kit'
import {
  clearLine,
  deleteLine,
  duplicateLine,
  emptyLinesAtEnd,
  headsOf,
  insertLine,
  moveLine,
  resizeTable,
  sizeOfTable,
  toggleHead,
  type Axis,
} from '../src/pages/post-edit/lib/change-table.ts'
import type { Doc } from './studio.ts'

const TIMES = 4000
const schema = getSchema([StarterKit, TableKit])

let seed = 7
function dice(sides: number): number {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff
  return (seed >> 8) % sides
}

const paragraph = (text: string): Doc => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })

function anyDoc(): Node {
  const width = 1 + dice(4)
  const heads = { row: dice(2) === 0, column: dice(2) === 0 }
  const rows = Array.from({ length: 1 + dice(4) }, (_, row) => ({
    type: 'tableRow',
    content: Array.from({ length: width }, (_, column) => ({
      type: (heads.row && row === 0) || (heads.column && column === 0) ? 'tableHeader' : 'tableCell',
      content: [paragraph(dice(4) === 0 ? '' : `${row}.${column}`)],
    })),
  }))
  return schema.nodeFromJSON({ type: 'doc', content: [paragraph('앞'), { type: 'table', content: rows }, paragraph('뒤')] })
}

const linesOf = (table: Node): string[][] => table.children.map((row) => row.children.map((cell) => cell.textContent))
const flip = (lines: string[][]) => lines[0].map((_, column) => lines.map((line) => line[column]))

test('행과 열을 어떻게 바꿔도 칸의 글자는 제자리를 지키고 머리글은 첫 줄에 남는다', () => {
  for (let time = 0; time < TIMES; time += 1) {
    const doc = anyDoc()
    const pos = doc.child(0).nodeSize
    const table = doc.child(1)
    const axis: Axis = dice(2) ? 'row' : 'column'
    const other: Axis = axis === 'row' ? 'column' : 'row'
    const before = axis === 'row' ? linesOf(table) : flip(linesOf(table))
    const size = sizeOfTable(table)
    const count = size[axis]
    const at = dice(count)
    const to = dice(count)
    const empty = before[0].map(() => '')
    const { tr } = EditorState.create({ doc })
    const act = (['insert', 'duplicate', 'clear', 'delete', 'move', 'head', 'grow', 'shrink'] as const)[time % 8]
    const spare = emptyLinesAtEnd(table, axis)
    const by = { row: 0, column: 0, [axis]: act === 'grow' ? 2 : -9 }
    const expected = {
      insert: before.toSpliced(at, 0, empty),
      duplicate: before.toSpliced(at, 0, before[at]),
      clear: before.with(at, empty),
      delete: before.toSpliced(at, 1),
      move: before.toSpliced(at, 1).toSpliced(to, 0, before[at]),
      head: before,
      grow: [...before, empty, empty],
      shrink: before.slice(0, count - spare),
    }[act]
    if (act === 'insert') insertLine(tr, pos, axis, at)
    if (act === 'duplicate') duplicateLine(tr, pos, axis, at)
    if (act === 'clear') clearLine(tr, pos, axis, at)
    if (act === 'delete') deleteLine(tr, pos, axis, at)
    if (act === 'move') moveLine(tr, pos, axis, at, to)
    if (act === 'head') toggleHead(tr, pos, axis)
    if (act === 'grow' || act === 'shrink') resizeTable(tr, pos, by)

    const story = `${act} ${axis} ${at}→${to}\n${table}\n${tr.doc}`
    expect(() => tr.doc.check(), story).not.toThrow()
    expect(tr.doc.firstChild!.textContent + tr.doc.lastChild!.textContent, story).toBe('앞뒤')
    if (act === 'delete' && count === 1) {
      expect(tr.doc.childCount, story).toBe(2)
      continue
    }
    const after = tr.doc.child(1)
    expect(axis === 'row' ? linesOf(after) : flip(linesOf(after)), story).toEqual(expected)
    expect(TableMap.get(after).problems, story).toBeNull()
    const now = sizeOfTable(after)
    if (Math.min(size.row, size.column, now.row, now.column) === 1) continue
    const heads = headsOf(table)
    expect(headsOf(after), story).toEqual({ [axis]: act === 'head' ? !heads[axis] : heads[axis], [other]: heads[other] })
  }
})
