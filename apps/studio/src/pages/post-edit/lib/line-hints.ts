import { Extension } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { Plugin, PluginKey, type Selection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import i18n from '@/shared/i18n'
import { blocksIn } from './block-tree'

const hintAt = (pos: number, node: Node, hint: string) =>
  Decoration.node(pos, pos + node.nodeSize, { class: 'empty-line', 'data-hint-text': hint })

const headingHint = (level: 1 | 2 | 3) => i18n.t(`postEdit.blocks.heading${level}`)

function hintForCursor({ empty, $from }: Selection): string | null {
  if (!empty || $from.parent.type.name !== 'paragraph' || $from.parent.content.size > 0) return null
  const holder = $from.node(-1).type.name
  if (holder.startsWith('table')) return null
  if (holder === 'doc' || holder === 'nested' || $from.index(-1) > 0) return i18n.t('postEdit.linePlaceholder')
  if (holder === 'listItem') return i18n.t('postEdit.listPlaceholder')
  return holder === 'blockquote' || holder === 'callout' ? i18n.t(`postEdit.blocks.${holder}`) : null
}

export const LineHints = Extension.create({
  name: 'lineHints',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('lineHints'),
        props: {
          decorations: ({ doc, selection }) => {
            const wholeBodyEmpty = doc.childCount === 1 && doc.child(0).type.name === 'paragraph' && doc.child(0).content.size === 0
            if (wholeBodyEmpty) return null
            const hints = blocksIn(doc)
              .filter(({ node }) => node.type.name === 'heading' && node.content.size === 0)
              .map(({ pos, node }) => hintAt(pos, node, headingHint(node.attrs.level)))
            const hint = hintForCursor(selection)
            if (hint) hints.push(hintAt(selection.$from.before(), selection.$from.parent, hint))
            return DecorationSet.create(doc, hints)
          },
        },
      }),
    ]
  },
})
