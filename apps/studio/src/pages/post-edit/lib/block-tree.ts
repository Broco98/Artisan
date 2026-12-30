import type { Node, ResolvedPos } from '@tiptap/pm/model'

export interface PlacedBlock {
  pos: number
  node: Node
}

const PARENTS = ['listItem', 'blockquote', 'callout', 'nested']

export const isList = (node: Node) => node.type.name === 'bulletList' || node.type.name === 'orderedList'
export const isItem = (node: Node) => node.type.name === 'listItem'
export const isParent = (node: Node) => PARENTS.includes(node.type.name)
export const canHoldBlocks = (node: Node) => isParent(node) || node.type.name === 'paragraph'
export const endOf = ({ pos, node }: PlacedBlock) => pos + node.nodeSize
export const endOfFirstLine = ({ pos, node }: PlacedBlock) => pos + 1 + node.child(0).nodeSize
export const firstLineIn = (block: PlacedBlock): PlacedBlock =>
  isParent(block.node) ? { pos: block.pos + 1, node: block.node.child(0) } : block

export function lastLineOf(block: PlacedBlock): PlacedBlock {
  const { lastChild } = block.node
  if (!lastChild || !(isList(block.node) || isParent(block.node))) return block
  return lastLineOf({ pos: endOf(block) - 1 - lastChild.nodeSize, node: lastChild })
}

export function childrenOf(parent: Node, start: number): PlacedBlock[] {
  const children: PlacedBlock[] = []
  parent.forEach((node, offset) => children.push({ pos: start + offset, node }))
  return children
}

export function insideOf({ pos, node }: PlacedBlock): PlacedBlock[] {
  if (isList(node)) return childrenOf(node, pos + 1)
  return isParent(node) ? childrenOf(node, pos + 1).slice(1) : []
}

export function blocksIn(doc: Node): PlacedBlock[] {
  const found: PlacedBlock[] = []
  const walk = (children: PlacedBlock[]) => {
    for (const child of children) {
      if (!isList(child.node)) found.push(child)
      walk(insideOf(child))
    }
  }
  walk(childrenOf(doc, 0))
  return found
}

function isBlockPlace($pos: ResolvedPos): boolean {
  const { parent } = $pos
  return $pos.depth === 0 || isList(parent) || (isParent(parent) && $pos.index() > 0)
}

export function blockAt(doc: Node, pos: number): PlacedBlock | null {
  if (pos < 0 || pos > doc.content.size) return null
  const $pos = doc.resolve(pos)
  const { nodeAfter } = $pos
  return nodeAfter && !isList(nodeAfter) && isBlockPlace($pos) ? { pos, node: nodeAfter } : null
}

export function blockAround($pos: ResolvedPos): PlacedBlock | null {
  const doc = $pos.node(0)
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    const block = blockAt(doc, $pos.before(depth))
    if (block) return block
  }
  const { nodeAfter, nodeBefore } = $pos
  const beside = nodeAfter ? $pos.pos : nodeBefore ? $pos.pos - nodeBefore.nodeSize : -1
  return blockAt(doc, beside) ?? blocksIn(doc).findLast(({ pos }) => pos <= $pos.pos) ?? null
}

export function parentOf(doc: Node, pos: number): PlacedBlock | null {
  const $pos = doc.resolve(pos)
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    if (isParent($pos.node(depth))) return { pos: $pos.before(depth), node: $pos.node(depth) }
  }
  return null
}

export function wholeBlocksBetween(doc: Node, from: number, to: number): PlacedBlock[] {
  const whole: PlacedBlock[] = []
  for (const block of blocksIn(doc)) {
    const last = whole.at(-1)
    if (block.pos < from || endOf(block) > to || (last && block.pos < endOf(last))) continue
    whole.push(block)
  }
  return whole
}
