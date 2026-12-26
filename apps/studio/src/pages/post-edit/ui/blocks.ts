import type { ChainedCommands, Editor } from '@tiptap/core'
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

type BlockId = keyof typeof ko.postEdit.blocks
type BlockGroupId = keyof typeof ko.postEdit.blockGroups

export interface Block {
  id: BlockId
  icon: LucideIcon
  englishAliases: string[]
  typed?: string
  insert: (chain: ChainedCommands) => ChainedCommands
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
  { id: 'horizontalRule', icon: Minus, englishAliases: ['hr', 'divider', 'line'], typed: '---', insert: (c) => c.setHorizontalRule() },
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
export const TEXT_BLOCKS = BLOCKS.filter((block) => !WITHOUT_TEXT.includes(block.id))
const [PLAIN_TEXT, ...MARKED_TEXT] = TEXT_BLOCKS

function isInside(editor: Editor, { id }: Block): boolean {
  return id.startsWith('heading') ? editor.isActive('heading', { level: Number(id.at(-1)) }) : editor.isActive(id)
}

export function blockAround(editor: Editor): Block {
  return MARKED_TEXT.find((block) => isInside(editor, block)) ?? PLAIN_TEXT
}

export function turnInto(editor: Editor, block: Block) {
  if (isInside(editor, block) && block !== PLAIN_TEXT) return
  block.insert(editor.chain().focus().clearNodes()).run()
}

function withoutSpacesLowercased(text: string): string {
  return text.replace(/\s+/g, '').toLowerCase()
}

export function blocksNamed(query: string): Block[] {
  if (/^\s/.test(query)) return []
  const typed = withoutSpacesLowercased(query)
  return BLOCKS.filter((block) =>
    [
      i18n.t(`postEdit.blocks.${block.id}`),
      ...i18n.t(`postEdit.blockAliases.${block.id}`).split(' '),
      ...block.englishAliases,
    ].some((name) => name !== '' && withoutSpacesLowercased(name).includes(typed)),
  )
}

export function canInsertHere(editor: Editor, block: Block): boolean {
  return block.insert(editor.can().chain()).run()
}

export function writingBlockPosition(editor: Editor): number {
  const { $from } = editor.state.selection
  return $from.depth === 0 ? $from.pos : $from.before(1)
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
