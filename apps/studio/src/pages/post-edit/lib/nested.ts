import { mergeAttributes, Node } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { dropLonelyParents } from './change-blocks.ts'

export const FIRST_LINE_AND_BLOCKS = 'paragraph block*'

export const Nested = Node.create({
  name: 'nested',
  group: 'block',
  content: FIRST_LINE_AND_BLOCKS,

  parseHTML() {
    return [{ tag: 'div[data-nested]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes({ 'data-nested': '' }, HTMLAttributes), 0]
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('lonelyParents'),
        appendTransaction: (transactions, _before, { tr }) => {
          if (!transactions.some(({ docChanged }) => docChanged)) return null
          dropLonelyParents(tr)
          return tr.docChanged ? tr : null
        },
      }),
    ]
  },
})
