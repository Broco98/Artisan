import type { Node } from '@tiptap/pm/model'
import { Selection, type Transaction } from '@tiptap/pm/state'
import { CellSelection, TableMap } from '@tiptap/pm/tables'
import { deleteBlocks } from './change-blocks.ts'

export type Axis = 'row' | 'column'
export type Size = Record<Axis, number>

interface Cell {
  node: Node | null
  head: boolean
}

interface Grid {
  rows: Cell[][]
  head: Record<Axis, boolean>
}

const EMPTY: Cell = { node: null, head: false }
const isHead = (cell: Node) => cell.type.name === 'tableHeader'
const flip = (rows: Cell[][]): Cell[][] => rows[0].map((_, column) => rows.map((row) => row[column]))

export function sizeOfTable(table: Node): Size {
  const { width, height } = TableMap.get(table)
  return { row: height, column: width }
}

export function headsOf(table: Node): Record<Axis, boolean> {
  const rows = rowsOf(table)
  const firstRow = rows[0].every(isHead)
  const firstColumn = rows.every((row) => isHead(row[0]))
  if (!firstRow || !firstColumn) return { row: firstRow, column: firstColumn }
  if (rows.length === 1) return { row: true, column: false }
  return { row: rows[0].length > 1, column: true }
}

function rowsOf(table: Node): Node[][] {
  return table.children.map((row) => [...row.children])
}

function gridOf(table: Node): Grid {
  const head = headsOf(table)
  const byPlace = (row: number, column: number) => (head.row && row === 0) || (head.column && column === 0)
  const rows = rowsOf(table).map((cells, row) =>
    cells.map((node, column) => ({ node, head: isHead(node) && !byPlace(row, column) })),
  )
  return { rows, head }
}

function writeGrid(tr: Transaction, pos: number, { rows, head }: Grid) {
  const table = tr.doc.nodeAt(pos)!
  const { tableRow, tableCell, tableHeader } = table.type.schema.nodes
  const written = rows.map((cells, row) =>
    tableRow.create(
      null,
      cells.map((cell, column) => {
        const type = cell.head || (head.row && row === 0) || (head.column && column === 0) ? tableHeader : tableCell
        if (!cell.node) return type.createAndFill()!
        return cell.node.type === type ? cell.node : type.create(cell.node.attrs, cell.node.content)
      }),
    ),
  )
  tr.replaceWith(pos + 1, pos + table.nodeSize - 1, written)
}

function changeLines(tr: Transaction, pos: number, axis: Axis, change: (lines: Cell[][]) => Cell[][]) {
  const grid = gridOf(tr.doc.nodeAt(pos)!)
  const rows = axis === 'row' ? change(grid.rows) : flip(change(flip(grid.rows)))
  writeGrid(tr, pos, { ...grid, rows })
}

export function chooseLine(tr: Transaction, pos: number, axis: Axis, index: number) {
  const map = TableMap.get(tr.doc.nodeAt(pos)!)
  const [first, last] =
    axis === 'row'
      ? [index * map.width, (index + 1) * map.width - 1]
      : [index, (map.height - 1) * map.width + index]
  tr.setSelection(CellSelection.create(tr.doc, pos + 1 + map.map[first], pos + 1 + map.map[last]))
}

function writeInLine(tr: Transaction, pos: number, axis: Axis, index: number) {
  const map = TableMap.get(tr.doc.nodeAt(pos)!)
  const cell = map.map[axis === 'row' ? index * map.width : index]
  tr.setSelection(Selection.near(tr.doc.resolve(pos + 1 + cell + 1)))
}

export function insertLine(tr: Transaction, pos: number, axis: Axis, at: number) {
  changeLines(tr, pos, axis, (lines) => lines.toSpliced(at, 0, lines[0].map(() => EMPTY)))
  writeInLine(tr, pos, axis, at)
}

export function duplicateLine(tr: Transaction, pos: number, axis: Axis, index: number) {
  changeLines(tr, pos, axis, (lines) => lines.toSpliced(index + 1, 0, lines[index]))
  chooseLine(tr, pos, axis, index + 1)
}

export function clearLine(tr: Transaction, pos: number, axis: Axis, index: number) {
  changeLines(tr, pos, axis, (lines) => lines.with(index, lines[index].map(({ head }) => ({ node: null, head }))))
  chooseLine(tr, pos, axis, index)
}

export function deleteLine(tr: Transaction, pos: number, axis: Axis, index: number) {
  const table = tr.doc.nodeAt(pos)!
  const count = sizeOfTable(table)[axis]
  if (count === 1) {
    const at = deleteBlocks(tr, pos, pos + table.nodeSize)
    tr.setSelection(Selection.near(tr.doc.resolve(at), -1))
    return
  }
  changeLines(tr, pos, axis, (lines) => lines.toSpliced(index, 1))
  writeInLine(tr, pos, axis, Math.min(index, count - 2))
}

export function moveLine(tr: Transaction, pos: number, axis: Axis, from: number, to: number) {
  changeLines(tr, pos, axis, (lines) => lines.toSpliced(from, 1).toSpliced(to, 0, lines[from]))
  chooseLine(tr, pos, axis, to)
}

export function toggleHead(tr: Transaction, pos: number, axis: Axis) {
  const grid = gridOf(tr.doc.nodeAt(pos)!)
  writeGrid(tr, pos, { ...grid, head: { ...grid.head, [axis]: !grid.head[axis] } })
  chooseLine(tr, pos, axis, 0)
}

export function emptyLinesAtEnd(table: Node, axis: Axis): number {
  const { rows } = gridOf(table)
  const lines = axis === 'row' ? rows : flip(rows)
  const written = lines.findLastIndex((line) => line.some(({ node }) => node !== null && node.textContent !== ''))
  return lines.length - 1 - Math.max(written, 0)
}

export function resizeTable(tr: Transaction, pos: number, by: Size) {
  const before = tr.doc.nodeAt(pos)!
  for (const axis of ['row', 'column'] as const) {
    const count = Math.max(by[axis], -emptyLinesAtEnd(before, axis))
    if (count === 0) continue
    changeLines(tr, pos, axis, (lines) =>
      count < 0 ? lines.slice(0, count) : [...lines, ...Array.from({ length: count }, () => lines[0].map(() => EMPTY))],
    )
  }
  const { row, column } = sizeOfTable(before)
  if (by.row > 0) writeInLine(tr, pos, 'row', row)
  else if (by.column > 0) writeInLine(tr, pos, 'column', column)
  else writeInLine(tr, pos, 'row', 0)
}
