import type { ChainedCommands, CommandProps, Editor } from '@tiptap/core'
import { NodeSelection, Selection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import {
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Lightbulb,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  SquareCode,
  Table,
  TextQuote,
  type LucideIcon,
} from 'lucide-react'
import i18n, { type ko } from '@/shared/i18n'
import { BlockSelection } from '../lib/block-selection'
import {
  blockAround as placedAround,
  blockAt,
  endOf,
  endOfFirstLine,
  firstLineIn,
  isItem,
  isParent,
  type PlacedBlock,
} from '../lib/block-tree'
import { kindOf, turnBlocks, type TextBlockId } from '../lib/change-blocks'
import { keysTyping } from '../lib/hangul-keys'

type BlockId = keyof typeof ko.postEdit.blocks
type BlockGroupId = keyof typeof ko.postEdit.blockGroups

export interface Block {
  id: BlockId
  icon: LucideIcon
  englishAliases: string[]
  typed?: string
  insert: (chain: ChainedCommands) => ChainedCommands
}

function writeAfterRule({ tr, dispatch }: CommandProps): boolean {
  const { selection } = tr
  if (!dispatch || !(selection instanceof NodeSelection) || !selection.node.isBlock) return true
  const words = selection.node.isAtom ? null : Selection.findFrom(selection.$from, 1, true)
  if (words && words.from < selection.to) tr.setSelection(words)
  else {
    tr.insert(selection.from, tr.doc.type.schema.nodes.paragraph.create())
    tr.setSelection(TextSelection.create(tr.doc, selection.from + 1))
  }
  return true
}

export const BLOCKS: Block[] = [
  { id: 'paragraph', icon: Pilcrow, englishAliases: ['text', 'paragraph'], insert: (c) => c.setParagraph() },
  { id: 'heading1', icon: Heading1, englishAliases: ['h1', 'heading1'], typed: '#', insert: (c) => c.setHeading({ level: 1 }) },
  { id: 'heading2', icon: Heading2, englishAliases: ['h2', 'heading2'], typed: '##', insert: (c) => c.setHeading({ level: 2 }) },
  { id: 'heading3', icon: Heading3, englishAliases: ['h3', 'heading3'], typed: '###', insert: (c) => c.setHeading({ level: 3 }) },
  { id: 'bulletList', icon: List, englishAliases: ['ul', 'bullet', 'list'], typed: '-', insert: (c) => c.toggleBulletList() },
  { id: 'orderedList', icon: ListOrdered, englishAliases: ['ol', 'number', 'list'], typed: '1.', insert: (c) => c.toggleOrderedList() },
  { id: 'blockquote', icon: TextQuote, englishAliases: ['quote', 'blockquote'], typed: '>', insert: (c) => c.setBlockquote() },
  { id: 'callout', icon: Lightbulb, englishAliases: ['callout', 'note'], insert: (c) => c.setCallout() },
  {
    id: 'horizontalRule',
    icon: Minus,
    englishAliases: ['hr', 'divider', 'line'],
    typed: '---',
    insert: (c) => c.setHorizontalRule().command(writeAfterRule),
  },
  {
    id: 'table',
    icon: Table,
    englishAliases: ['table'],
    insert: (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
  },
  {
    id: 'figure',
    icon: ImagePlus,
    englishAliases: ['image', 'img', 'photo', 'picture', 'figure'],
    insert: (c) => c.pickImages(),
  },
  { id: 'codeBlock', icon: SquareCode, englishAliases: ['code', 'pre'], typed: '```', insert: (c) => c.setCodeBlock() },
]

const MEDIA: BlockId[] = ['figure', 'codeBlock']

export function grouped(blocks: Block[]): { id: BlockGroupId; blocks: Block[] }[] {
  const groups = [
    { id: 'basic' as const, blocks: blocks.filter((block) => !MEDIA.includes(block.id)) },
    { id: 'media' as const, blocks: blocks.filter((block) => MEDIA.includes(block.id)) },
  ]
  return groups.filter((group) => group.blocks.length > 0)
}

const WITHOUT_TEXT: BlockId[] = ['horizontalRule', 'table', 'figure']
const isTextBlock = (block: Block): block is Block & { id: TextBlockId } => !WITHOUT_TEXT.includes(block.id)
export const TEXT_BLOCKS = BLOCKS.filter(isTextBlock)
const [PLAIN_TEXT, ...MARKED_TEXT] = TEXT_BLOCKS

export function blockAround({ state }: Editor): Block {
  const block = placedAround(state.selection.$from)
  const kind = block && kindOf(state.doc, block)
  return MARKED_TEXT.find(({ id }) => id === kind) ?? PLAIN_TEXT
}

export function turnInto(editor: Editor, id: TextBlockId) {
  const { doc, selection, tr } = editor.state
  const first = placedAround(selection.$from)
  const last = placedAround(selection.$to)
  if (!first || !last) return
  const touched = BlockSelection.create(doc, first.pos, last.pos)
  if (!(touched instanceof BlockSelection)) return
  const start = selection.from - firstLineIn(first).pos
  const end = selection.to - firstLineIn(last).pos
  const span = turnBlocks(tr, touched.blocks, id)
  const from = span && blockAt(tr.doc, span.first)
  const to = span && blockAt(tr.doc, first.pos === last.pos ? span.first : span.last)
  if (from && to) {
    const placeIn = (block: PlacedBlock, offset: number) => {
      const line = firstLineIn(block)
      return tr.doc.resolve(Math.min(line.pos + offset, endOf(line) - 1))
    }
    tr.setSelection(TextSelection.between(placeIn(from, start), placeIn(to, end)))
  }
  editor.view.dispatch(tr.scrollIntoView())
  editor.view.focus()
}

function asTyped(text: string): string {
  return keysTyping(text.replace(/\s+/g, '').toLowerCase())
}

export function blocksNamed(query: string): Block[] {
  if (/^\s/.test(query)) return []
  const typed = asTyped(query)
  return BLOCKS.filter((block) =>
    [
      i18n.t(`postEdit.blocks.${block.id}`),
      ...i18n.t(`postEdit.blockAliases.${block.id}`).split(' '),
      ...block.englishAliases,
    ].some((name) => name !== '' && asTyped(name).includes(typed)),
  )
}

export function canInsertHere(state: EditorState, { id }: Block): boolean {
  const { $from } = state.selection
  const here = placedAround($from)
  if (!here || firstLineIn(here).node !== $from.parent) return false
  return id !== 'paragraph' || kindOf(state.doc, here) !== 'paragraph'
}

function openLineInside({ state, view }: Editor, block: PlacedBlock) {
  const at = endOfFirstLine(block)
  const tr = state.tr.insert(at, state.schema.nodes.paragraph.create())
  view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(at + 1))))
}

const FRAMES = ['blockquote', 'callout']

export function insertHere(editor: Editor, block: Block) {
  const { $from } = editor.state.selection
  const here = placedAround($from)
  if (!here) return
  const written = $from.parent.content.size > 0
  const goesInside = written && (isTextBlock(block) ? FRAMES.includes(here.node.type.name) : isParent(here.node))
  if (goesInside) openLineInside(editor, here)
  if (isTextBlock(block)) return turnInto(editor, block.id)
  if (isParent(here.node) && !goesInside) turnInto(editor, 'paragraph')
  block.insert(editor.chain().focus()).run()
}

export function writeBeside(editor: Editor, pos: number, above: boolean) {
  const { tr, schema } = editor.state
  const block = blockAt(tr.doc, pos)
  if (!block) return
  const line = isItem(block.node) ? block.node.child(0) : block.node
  const empty = line.type.name === 'paragraph' && line.content.size === 0 && block.node.childCount <= 1
  const at = empty || above ? pos : endOf(block)
  const paragraph = schema.nodes.paragraph.create()
  if (!empty) tr.insert(at, isItem(block.node) ? schema.nodes.listItem.create(null, paragraph) : paragraph)
  tr.setSelection(Selection.near(tr.doc.resolve(at + 1)))
  editor.view.dispatch(tr.scrollIntoView())
  editor.view.focus()
  editor.view.dispatch(editor.state.tr.insertText('/'))
  eraseSlashLeftBehind(editor)
}

function eraseSlashLeftBehind(editor: Editor) {
  let line = editor.state.selection.$from.before()
  const watch = ({ transaction }: { transaction: Transaction }) => {
    line = transaction.mapping.map(line)
    const { $from } = editor.state.selection
    if ($from.depth > 0 && $from.parent.isTextblock && $from.before() === line) return
    editor.off('transaction', watch)
    const left = editor.state.doc.nodeAt(line)
    if (left?.type.name === 'paragraph' && left.textContent === '/') editor.view.dispatch(editor.state.tr.delete(line + 1, line + 2))
  }
  editor.on('transaction', watch)
}

export function writingBlockPosition(editor: Editor): number {
  const { $from } = editor.state.selection
  const block = placedAround($from)
  if (!block) return $from.pos
  return isItem(block.node) ? editor.state.doc.resolve(block.pos).before() : block.pos
}

export function addBlock(editor: Editor, block: Block, position: number) {
  const current = editor.state.doc.nodeAt(position)
  const emptyLine = current?.type.name === 'paragraph' && current.content.size === 0
  const below = position + (current?.nodeSize ?? 0)
  const chain = editor.chain().focus()
  if (emptyLine) chain.setTextSelection(position + 1)
  else chain.insertContentAt(below, { type: 'paragraph' }).setTextSelection(below + 1)
  block.insert(chain).run()
}
