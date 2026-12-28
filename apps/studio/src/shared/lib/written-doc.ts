import type { EditorEvents, JSONContent } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'

function endsWithEmptyLineBelowBlock(doc: Node): boolean {
  if (doc.childCount < 2) return false
  const line = doc.child(doc.childCount - 1)
  const above = doc.child(doc.childCount - 2)
  return line.type.name === 'paragraph' && line.childCount === 0 && above.type.name !== 'paragraph'
}

function withoutEmptyLineBelowBlock(doc: Node): Node {
  return endsWithEmptyLineBelowBlock(doc) ? doc.cut(0, doc.content.size - doc.child(doc.childCount - 1).nodeSize) : doc
}

export type WrittenDoc = (update: EditorEvents['update']) => JSONContent | null

export function writtenDocSince(opened: JSONContent): WrittenDoc {
  const openedWithoutLineBelow = opened.content?.at(-1)?.type !== 'paragraph'
  const written = (doc: Node) => (openedWithoutLineBelow ? withoutEmptyLineBelowBlock(doc) : doc)
  return ({ editor, transaction }) => {
    const now = written(editor.state.doc)
    return now.eq(written(transaction.before)) ? null : (now.toJSON() as JSONContent)
  }
}
