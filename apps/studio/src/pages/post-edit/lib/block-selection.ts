import { Slice, Fragment, type Node, type ResolvedPos } from '@tiptap/pm/model'
import {
  NodeSelection,
  Selection,
  SelectionRange,
  type EditorState,
  type SelectionBookmark,
  type Transaction,
} from '@tiptap/pm/state'
import type { Mappable } from '@tiptap/pm/transform'
import { blockAt, blocksIn, endOf, isList, wholeBlocksBetween, type PlacedBlock } from './block-tree.ts'
import { deleteBlocks } from './change-blocks.ts'

export class BlockSelection extends Selection {
  readonly anchorBlock: number
  readonly headBlock: number

  constructor(doc: Node, anchor: PlacedBlock, head: PlacedBlock) {
    const first = Math.min(anchor.pos, head.pos)
    const last = Math.max(anchor.pos, head.pos)
    const covered = blocksIn(doc).filter(({ pos }) => pos >= first && pos <= last)
    const $from = doc.resolve(first)
    const $to = doc.resolve(Math.max(...covered.map(endOf)))
    const [$anchor, $head]: ResolvedPos[] = head.pos < anchor.pos ? [$to, $from] : [$from, $to]
    super($anchor, $head, [new SelectionRange($from, $to)])
    this.anchorBlock = anchor.pos
    this.headBlock = head.pos
  }

  static create(doc: Node, anchor: number, head = anchor): Selection {
    const first = blockAt(doc, anchor)
    const last = blockAt(doc, head)
    if (first && last) return new BlockSelection(doc, first, last)
    return Selection.near(doc.resolve(Math.min(head, doc.content.size)))
  }

  static fromJSON(doc: Node, { anchor, head }: { anchor: number; head: number }): Selection {
    return BlockSelection.create(doc, anchor, head)
  }

  get blocks(): PlacedBlock[] {
    return wholeBlocksBetween(this.$from.node(0), this.from, this.to)
  }

  eq(other: Selection): boolean {
    return other instanceof BlockSelection && other.anchorBlock === this.anchorBlock && other.headBlock === this.headBlock
  }

  map(doc: Node, mapping: Mappable): Selection {
    return new BlockBookmark(this.anchorBlock, this.headBlock).map(mapping).resolve(doc)
  }

  content(): Slice {
    const { $from, $to } = this
    if (!$from.sameParent($to)) return super.content()
    const blocks = $from.parent.content.cut($from.parentOffset, $to.parentOffset)
    return isList($from.parent) ? new Slice(Fragment.from($from.parent.copy(blocks)), 1, 1) : new Slice(blocks, 0, 0)
  }

  replace(tr: Transaction, content = Slice.empty) {
    if (content.size > 0) return super.replace(tr, content)
    const at = deleteBlocks(tr, this.from, this.to)
    tr.setSelection(Selection.near(tr.doc.resolve(at), -1))
  }

  toJSON() {
    return { type: 'blocks', anchor: this.anchorBlock, head: this.headBlock }
  }

  getBookmark(): SelectionBookmark {
    return new BlockBookmark(this.anchorBlock, this.headBlock)
  }
}

BlockSelection.prototype.visible = false
Selection.jsonID('blocks', BlockSelection)

class BlockBookmark implements SelectionBookmark {
  readonly anchor: number
  readonly head: number

  constructor(anchor: number, head: number) {
    this.anchor = anchor
    this.head = head
  }

  map(mapping: Mappable) {
    return new BlockBookmark(mapping.map(this.anchor), mapping.map(this.head))
  }

  resolve(doc: Node): Selection {
    return BlockSelection.create(doc, this.anchor, this.head)
  }
}

const TABLE_PARTS = ['row', 'cell', 'header_cell']

export function ratherThanNodeSelection({ doc, selection }: EditorState): Selection | null {
  if (!(selection instanceof NodeSelection) || !selection.node.isBlock) return null
  if (TABLE_PARTS.includes(selection.node.type.spec.tableRole)) return null
  const rather = BlockSelection.create(doc, selection.from)
  return rather instanceof NodeSelection ? null : rather
}
