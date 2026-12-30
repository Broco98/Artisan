import { Extension } from '@tiptap/core'
import { Fragment, Slice, type Node, type ResolvedPos } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { wordsIn } from './change-blocks'

const CELLS = ['cell', 'header_cell']
const AFTER_TABLE_PASTE = 50

function isInCell($pos: ResolvedPos): boolean {
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    if (CELLS.includes($pos.node(depth).type.spec.tableRole)) return true
  }
  return false
}

function holdsMoreThanParagraphs(content: Fragment): boolean {
  let more = false
  content.descendants((node) => {
    if (node.isBlock && node.type.name !== 'paragraph') more = true
    return !more
  })
  return more
}

function linesIn(content: Fragment): Node[] {
  const lines: Node[] = []
  content.forEach((node) => {
    if (node.isTextblock) lines.push(node.type.schema.nodes.paragraph.create(null, wordsIn(node)))
    else lines.push(...linesIn(node.content))
  })
  return lines
}

export function asLinesOfCell({ content, openStart, openEnd }: Slice): Slice {
  return new Slice(Fragment.from(linesIn(content)), Math.min(openStart, 1), Math.min(openEnd, 1))
}

export const PasteInCell = Extension.create({
  name: 'pasteInCell',
  priority: AFTER_TABLE_PASTE,

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('pasteInCell'),
        props: {
          handlePaste: (view, _event, slice) => {
            const { selection, tr } = view.state
            const writingInCell = selection instanceof TextSelection && isInCell(selection.$from)
            if (!writingInCell || !holdsMoreThanParagraphs(slice.content)) return false
            const lines = asLinesOfCell(slice)
            if (lines.size > 0) {
              view.dispatch(tr.replaceSelection(lines).scrollIntoView().setMeta('paste', true).setMeta('uiEvent', 'paste'))
            }
            return true
          },
        },
      }),
    ]
  },
})
