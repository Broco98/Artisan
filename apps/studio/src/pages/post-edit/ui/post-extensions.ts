import type { Attributes, Extensions } from '@tiptap/core'
import { Blockquote } from '@tiptap/extension-blockquote'
import { Code } from '@tiptap/extension-code'
import { ListItem, OrderedList } from '@tiptap/extension-list'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import { Placeholder, Selection } from '@tiptap/extensions'
import StarterKit from '@tiptap/starter-kit'
import { BlockKeys, EarlyBlockKeys, InsideKeys } from '../lib/block-keys'
import { LineHints } from '../lib/line-hints'
import { FIRST_LINE_AND_BLOCKS, Nested } from '../lib/nested'
import { PasteInCell } from '../lib/paste-in-cell'
import { PastedRange } from '../lib/pasted-range'
import { TypedArrows } from '../lib/typed-arrows'
import { Callout } from './callout'
import { CodeBlockWithLanguage } from './code-block'
import { Figure } from './figure'
import { PostImages, type PostImagesOptions } from './post-images'
import { SlashCommand } from './slash-command'

export function isAllowedLink(href: string): boolean {
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(href).protocol)
  } catch {
    return false
  }
}

const CODE_INDENT = 2

const ArtisanListItem = ListItem.extend({ content: FIRST_LINE_AND_BLOCKS })

const ArtisanOrderedList = OrderedList.extend({
  addAttributes() {
    const { type: _type, ...attributes } = (this.parent?.() ?? {}) as Attributes
    return attributes
  },
})

const CodeWithOtherMarks = Code.extend({ excludes: '' })

const ArtisanBlockquote = Blockquote.extend({ content: FIRST_LINE_AND_BLOCKS })

function cellAttributesWithoutAlignOrMerging(parent: Attributes): Attributes {
  const { align: _align, ...attributes } = parent
  return {
    ...attributes,
    colspan: { ...attributes.colspan, parseHTML: () => 1 },
    rowspan: { ...attributes.rowspan, parseHTML: () => 1 },
  }
}
const ArtisanTableHeader = TableHeader.extend({
  content: 'paragraph+',
  addAttributes() {
    return cellAttributesWithoutAlignOrMerging((this.parent?.() ?? {}) as Attributes)
  },
})
const ArtisanTableCell = TableCell.extend({
  content: 'paragraph+',
  addAttributes() {
    return cellAttributesWithoutAlignOrMerging((this.parent?.() ?? {}) as Attributes)
  },
})

export interface PostExtensionsOptions {
  placeholder: string
  images: PostImagesOptions
}

export function postExtensions({ placeholder, images }: PostExtensionsOptions): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        defaultProtocol: 'https',
        isAllowedUri: (url) => isAllowedLink(url),
      },
      listItem: false,
      orderedList: false,
      blockquote: false,
      code: false,
      codeBlock: false,
    }),
    CodeWithOtherMarks,
    ArtisanListItem,
    ArtisanOrderedList,
    ArtisanBlockquote,
    Callout,
    Nested,
    CodeBlockWithLanguage.configure({ enableTabIndentation: true, tabSize: CODE_INDENT }),
    Table.configure({ resizable: false }),
    TableRow,
    ArtisanTableHeader,
    ArtisanTableCell,
    Figure,
    PostImages.configure(images),
    Placeholder.configure({ placeholder }),
    Selection.configure({ className: 'kept-selection' }),
    InsideKeys,
    SlashCommand,
    EarlyBlockKeys,
    BlockKeys,
    PasteInCell,
    PastedRange,
    TypedArrows,
    LineHints,
  ]
}
