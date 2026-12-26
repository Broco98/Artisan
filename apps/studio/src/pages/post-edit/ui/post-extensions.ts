import type { Attributes, Extensions } from '@tiptap/core'
import { Blockquote } from '@tiptap/extension-blockquote'
import { ListItem, OrderedList } from '@tiptap/extension-list'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import { Placeholder, Selection } from '@tiptap/extensions'
import StarterKit from '@tiptap/starter-kit'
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

const ArtisanListItem = ListItem.extend({ content: 'paragraph (bulletList | orderedList)*' })

const ArtisanOrderedList = OrderedList.extend({
  addAttributes() {
    const { type: _type, ...attributes } = (this.parent?.() ?? {}) as Attributes
    return attributes
  },
})

const ArtisanBlockquote = Blockquote.extend({ content: 'paragraph+' })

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
      codeBlock: false,
    }),
    ArtisanListItem,
    ArtisanOrderedList,
    ArtisanBlockquote,
    Callout,
    CodeBlockWithLanguage,
    Table.configure({ resizable: false }),
    TableRow,
    ArtisanTableHeader,
    ArtisanTableCell,
    Figure,
    PostImages.configure(images),
    Placeholder.configure({ placeholder }),
    Selection.configure({ className: 'kept-selection' }),
    SlashCommand,
  ]
}
