import { Fragment, type Node, type Schema } from '@tiptap/pm/model'
import type { Transaction } from '@tiptap/pm/state'
import {
  blockAt,
  blocksIn,
  canHoldBlocks,
  endOf,
  endOfFirstLine,
  firstLineIn,
  insideOf,
  isItem,
  isList,
  isParent,
  parentOf,
  wholeBlocksBetween,
  type PlacedBlock,
} from './block-tree.ts'

export type TextBlockId =
  | 'paragraph'
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'bulletList'
  | 'orderedList'
  | 'blockquote'
  | 'callout'
  | 'codeBlock'

export interface BlockSpan {
  first: number
  last: number
}

export function deleteBlocks(tr: Transaction, from: number, to: number): number {
  let $from = tr.doc.resolve(from)
  let $to = tr.doc.resolve(to)
  while ($from.depth > 0 && $from.parentOffset === 0 && $to.pos >= $from.end()) $from = tr.doc.resolve($from.before())
  while ($to.depth > 0 && $to.pos === $to.end() && $from.pos <= $to.start()) $to = tr.doc.resolve($to.after())
  const at = $from.pos
  tr.delete(at, $to.pos)
  return joinListsBeside(tr, Math.min(at, tr.doc.content.size))
}

function joinListsBeside(tr: Transaction, pos: number): number {
  const $pos = tr.doc.resolve(pos)
  const start = tr.mapping.maps.length
  if (isList($pos.parent) && $pos.pos === $pos.end()) joinListsAt(tr, $pos.after())
  if (isList($pos.parent) && $pos.parentOffset === 0) joinListsAt(tr, $pos.before())
  if (!isList($pos.parent)) joinListsAt(tr, pos)
  return tr.mapping.slice(start).map(pos)
}

function joinListsAt(tr: Transaction, pos: number): boolean {
  const { nodeBefore, nodeAfter } = tr.doc.resolve(pos)
  if (!nodeBefore || !nodeAfter || !isList(nodeBefore) || nodeBefore.type !== nodeAfter.type) return false
  tr.join(pos)
  return true
}

interface TakenBlock {
  node: Node
  list: Node
}

function asStandingBlocks(taken: TakenBlock[]): Node[] {
  const standing: Node[] = []
  for (const { node, list } of taken) {
    const last = standing.at(-1)
    if (!isItem(node)) standing.push(node)
    else if (last?.type === list.type) standing[standing.length - 1] = last.copy(last.content.addToEnd(node))
    else standing.push(list.type.create(null, node))
  }
  return standing
}

function insertStanding(tr: Transaction, at: number, standing: Node[]): BlockSpan {
  const content = Fragment.from(standing)
  tr.insert(at, content)
  const inserted = wholeBlocksBetween(tr.doc, at, at + content.size)
  const joinedFrom = tr.mapping.maps.length
  joinListsAt(tr, at + content.size)
  joinListsAt(tr, at)
  const joined = tr.mapping.slice(joinedFrom)
  return { first: joined.map(inserted[0].pos), last: joined.map(inserted[inserted.length - 1].pos) }
}

function insertBlocks(tr: Transaction, at: number, taken: TakenBlock[]): BlockSpan {
  const $at = tr.doc.resolve(at)
  if (!isList($at.parent)) return insertStanding(tr, at, asStandingBlocks(taken))
  if (taken.every(({ node }) => isItem(node))) return insertStanding(tr, at, taken.map(({ node }) => node))
  if ($at.parentOffset === 0) return insertStanding(tr, $at.before(), asStandingBlocks(taken))
  if ($at.pos === $at.end()) return insertStanding(tr, $at.after(), asStandingBlocks(taken))
  tr.split(at)
  return insertStanding(tr, at + 1, asStandingBlocks(taken))
}

const takenFrom = (doc: Node, blocks: PlacedBlock[]): TakenBlock[] =>
  blocks.map(({ node, pos }) => ({ node, list: doc.resolve(pos).parent }))

export function moveBlocks(tr: Transaction, blocks: PlacedBlock[], to: number): BlockSpan | null {
  if (blocks.length === 0) return null
  const from = blocks[0].pos
  const end = endOf(blocks[blocks.length - 1])
  if (to >= from && to <= end) return null
  const taken = takenFrom(tr.doc, blocks)
  const start = tr.mapping.maps.length
  deleteBlocks(tr, from, end)
  return insertBlocks(tr, tr.mapping.slice(start).map(to), taken)
}

export function copyBlocks(tr: Transaction, blocks: PlacedBlock[], to: number): BlockSpan {
  return insertBlocks(tr, to, takenFrom(tr.doc, blocks))
}

function makeRoomIn(tr: Transaction, parent: PlacedBlock): PlacedBlock | null {
  if (!canHoldBlocks(parent.node)) return null
  if (isParent(parent.node)) return parent
  const nested = parent.node.type.schema.nodes.nested.create(null, parent.node)
  tr.replaceWith(parent.pos, endOf(parent), nested)
  return { pos: parent.pos, node: nested }
}

export function dropLonelyParents(tr: Transaction) {
  const lonely = blocksIn(tr.doc).filter(({ node }) => node.type.name === 'nested' && node.childCount === 1)
  for (const block of lonely.toReversed()) {
    const range = tr.doc.resolve(block.pos + 1).blockRange(tr.doc.resolve(endOf(block) - 1))
    if (range) tr.lift(range, range.depth - 1)
  }
}

function putInside(tr: Transaction, taken: TakenBlock[], parentPos: number, atEnd: boolean): BlockSpan | null {
  const parent = blockAt(tr.doc, parentPos)
  const room = parent && makeRoomIn(tr, parent)
  return room && insertStanding(tr, atEnd ? endOf(room) - 1 : endOfFirstLine(room), asStandingBlocks(taken))
}

export function moveInside(tr: Transaction, blocks: PlacedBlock[], parentPos: number, atEnd = false): BlockSpan | null {
  const parent = blockAt(tr.doc, parentPos)
  if (blocks.length === 0 || !parent || !canHoldBlocks(parent.node)) return null
  const from = blocks[0].pos
  const end = endOf(blocks[blocks.length - 1])
  if (parentPos >= from && parentPos < end) return null
  const taken = takenFrom(tr.doc, blocks)
  const start = tr.mapping.maps.length
  deleteBlocks(tr, from, end)
  return putInside(tr, taken, tr.mapping.slice(start).map(parentPos), atEnd)
}

export function copyInside(tr: Transaction, blocks: PlacedBlock[], parentPos: number): BlockSpan | null {
  return putInside(tr, takenFrom(tr.doc, blocks), parentPos, false)
}

export function placeAbove(doc: Node, from: number): number | null {
  const $from = doc.resolve(from)
  const { nodeBefore, parent } = $from
  if (isParent(parent) && $from.index() === 1) return $from.before()
  if (nodeBefore) return from - nodeBefore.nodeSize
  return $from.depth === 0 ? null : placeAbove(doc, $from.before())
}

export function placeBelow(doc: Node, to: number): number | null {
  const $to = doc.resolve(to)
  if ($to.nodeAfter) return to + $to.nodeAfter.nodeSize
  if ($to.depth === 0) return null
  return isParent($to.parent) ? $to.after() : placeBelow(doc, $to.after())
}

function blockAbove(doc: Node, pos: number): PlacedBlock | null {
  const $pos = doc.resolve(pos)
  const { nodeBefore, parent } = $pos
  if (!nodeBefore) return isList(parent) ? blockAbove(doc, $pos.before()) : null
  if (isParent(parent) && $pos.index() === 1) return null
  const above = { pos: pos - nodeBefore.nodeSize, node: nodeBefore }
  return isList(nodeBefore) ? (insideOf(above).at(-1) ?? null) : above
}

export function indentBlocks(tr: Transaction, blocks: PlacedBlock[]): BlockSpan | null {
  const above = blocks.length > 0 ? blockAbove(tr.doc, blocks[0].pos) : null
  return above ? moveInside(tr, blocks, above.pos, true) : null
}

function restOfParent(doc: Node, last: PlacedBlock, parent: PlacedBlock): PlacedBlock[] {
  return wholeBlocksBetween(doc, endOf(last), endOf(parent) - 1)
}

export function outdentBlocks(tr: Transaction, blocks: PlacedBlock[]): BlockSpan | null {
  if (blocks.length === 0) return null
  const last = blocks[blocks.length - 1]
  const parent = parentOf(tr.doc, blocks[0].pos)
  if (!parent || endOf(last) > endOf(parent)) return null
  const rest = canHoldBlocks(last.node) ? restOfParent(tr.doc, last, parent) : []
  const start = tr.mapping.maps.length
  const span = moveBlocks(tr, blocks, endOf(parent))
  if (!span || rest.length === 0) return span
  const change = tr.mapping.slice(start)
  const followers = rest.map(({ pos }) => blockAt(tr.doc, change.map(pos)))
  if (followers.some((each) => each === null)) return span
  const joined = tr.mapping.maps.length
  moveInside(tr, followers as PlacedBlock[], span.last, true)
  const moved = tr.mapping.slice(joined)
  return { first: moved.map(span.first), last: moved.map(span.last) }
}

interface Written {
  text: Fragment
  children: Node[]
}

export const holdsWords = (node: Node) => node.isTextblock && !node.type.spec.code

export function wordsIn(node: Node): Fragment {
  if (!node.type.spec.code) return node.content
  const { schema } = node.type
  const lines = node.textContent.split('\n')
  const text = lines.flatMap((line, n) => [
    ...(n > 0 ? [schema.nodes.hardBreak.create()] : []),
    ...(line ? [schema.text(line)] : []),
  ])
  return Fragment.from(text)
}

function readBlock({ node }: PlacedBlock): Written {
  if (isParent(node)) return { text: node.child(0).content, children: [...node.children].slice(1) }
  return { text: wordsIn(node), children: [] }
}

const plainText = (line: Fragment) =>
  line.textBetween(0, line.size, '\n', (leaf) => (leaf.type.name === 'hardBreak' ? '\n' : ''))

function writeAs(id: TextBlockId, { text, children }: Written, schema: Schema): Node[] {
  const { nodes } = schema
  const line = nodes.paragraph.create(null, text)
  switch (id) {
    case 'paragraph':
      return children.length > 0 ? [nodes.nested.create(null, [line, ...children])] : [line]
    case 'bulletList':
    case 'orderedList':
      return [nodes[id].create(null, nodes.listItem.create(null, [line, ...children]))]
    case 'blockquote':
    case 'callout':
      return [nodes[id].create(null, [line, ...children])]
    case 'codeBlock': {
      const code = plainText(text)
      return [nodes.codeBlock.create(null, code ? schema.text(code) : null), ...children]
    }
    default:
      return [nodes.heading.create({ level: Number(id.at(-1)) }, text), ...children]
  }
}

const listOf = (list: Node, attrs: Node['attrs'] | null, items: Node[]) =>
  items.length > 0 ? [list.type.create(attrs, items)] : []

interface Turned {
  from: number
  to: number
}

export const holdsText = ({ node }: PlacedBlock) => !node.isAtom && node.type.name !== 'table' && node.type.name !== 'horizontalRule'

function turnBlock(tr: Transaction, block: PlacedBlock, id: TextBlockId): Turned {
  const { pos, node } = block
  if (!holdsText(block) || kindOf(tr.doc, block) === id) return { from: pos, to: endOf(block) }
  const written = writeAs(id, readBlock(block), node.type.schema)
  const $pos = tr.doc.resolve(pos)
  let at = pos
  if (isItem(node)) {
    const list = $pos.parent
    const before = listOf(list, list.attrs, list.children.slice(0, $pos.index()))
    const after = listOf(list, null, list.children.slice($pos.index() + 1))
    const listPos = $pos.before()
    tr.replaceWith(listPos, listPos + list.nodeSize, [...before, ...written, ...after])
    at = listPos + Fragment.from(before).size
  } else tr.replaceWith(pos, endOf(block), written)
  const end = at + Fragment.from(written).size
  const start = tr.mapping.maps.length
  joinListsAt(tr, end)
  joinListsAt(tr, at)
  const joined = tr.mapping.slice(start)
  const [first] = written
  const from = isList(first) ? at + 1 : at
  const lastIsList = isList(written[written.length - 1])
  return { from: joined.map(from), to: joined.map(lastIsList ? end - 1 : end, -1) }
}

export function joinWithAbove(tr: Transaction, block: PlacedBlock): { pos: number; offset: number } | null {
  const above = blockAbove(tr.doc, block.pos)
  if (!above || !canHoldBlocks(above.node) || insideOf(above).length > 0) return null
  const line = firstLineIn(above)
  const { text, children } = readBlock(block)
  deleteBlocks(tr, block.pos, endOf(block))
  tr.insert(endOf(line) - 1, text)
  const grown = blockAt(tr.doc, above.pos)
  const room = children.length > 0 && grown && makeRoomIn(tr, grown)
  if (room) tr.insert(endOf(room) - 1, children)
  return { pos: above.pos, offset: line.node.content.size }
}

function blocksInside(doc: Node, block: PlacedBlock): PlacedBlock[] {
  return isParent(block.node) ? wholeBlocksBetween(doc, endOfFirstLine(block), endOf(block) - 1) : []
}

export function joinLines(tr: Transaction, line: PlacedBlock, below: PlacedBlock): number {
  const at = endOf(line) - 1
  outdentBlocks(tr, blocksInside(tr.doc, below))
  const alone = blockAt(tr.doc, below.pos)
  if (!alone) return at
  const { text } = readBlock(alone)
  deleteBlocks(tr, alone.pos, endOf(alone))
  tr.insert(at, text)
  return at
}

export function kindOf(doc: Node, { pos, node }: PlacedBlock): string {
  if (isItem(node)) return doc.resolve(pos).parent.type.name
  if (node.type.name === 'nested') return 'paragraph'
  return node.type.name === 'heading' ? `heading${node.attrs.level}` : node.type.name
}

export function turnBlocks(tr: Transaction, blocks: PlacedBlock[], id: TextBlockId): BlockSpan | null {
  let turned: Turned[] = []
  for (const { pos } of blocks.toReversed()) {
    const start = tr.mapping.maps.length
    const block = blockAt(tr.doc, pos)
    if (!block) continue
    const now = turnBlock(tr, block, id)
    const change = tr.mapping.slice(start)
    turned = [now, ...turned.map(({ from, to }) => ({ from: change.map(from), to: change.map(to, -1) }))]
  }
  const first = turned[0]
  const last = turned.at(-1)
  if (!first || !last) return null
  const placed = blocksIn(tr.doc).filter(({ pos }) => pos >= first.from && pos < last.to)
  return { first: placed[0].pos, last: placed[placed.length - 1].pos }
}
