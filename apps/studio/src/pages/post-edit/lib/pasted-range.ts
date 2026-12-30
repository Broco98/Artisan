import { Extension } from '@tiptap/core'
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state'

interface Range {
  from: number
  to: number
}

function changedRange({ mapping }: Transaction): Range | null {
  let from = Infinity
  let to = -Infinity
  mapping.maps.forEach((map, step) => {
    const later = mapping.slice(step + 1)
    map.forEach((_oldStart, _oldEnd, start, end) => {
      from = Math.min(from, later.map(start, -1))
      to = Math.max(to, later.map(end, 1))
    })
  })
  return from < to ? { from, to } : null
}

const asLongAs = ({ from, to }: Range) => ' '.repeat(to - from)

interface PastedRangeStorage {
  copiedInEditor: boolean
}

export const PastedRange = Extension.create<Record<string, never>, PastedRangeStorage>({
  name: 'pastedRange',

  addStorage() {
    return { copiedInEditor: false }
  },

  addProseMirrorPlugins() {
    const { storage } = this
    return [
      new Plugin({
        key: new PluginKey('pastedRange'),
        props: {
          handleDOMEvents: {
            paste: (_view, event) => {
              storage.copiedInEditor = !!event.clipboardData?.getData('text/html').includes('data-pm-slice')
              return false
            },
          },
        },
      }),
    ]
  },

  dispatchTransaction({ transaction, next }) {
    const pastedFromOutside = transaction.getMeta('uiEvent') === 'paste' && !this.storage.copiedInEditor
    const range = pastedFromOutside && !transaction.getMeta('applyPasteRules') ? changedRange(transaction) : null
    if (range) transaction.setMeta('applyPasteRules', { from: range.from, text: asLongAs(range) })
    next(transaction)
  },
})
