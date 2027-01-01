import { getChangedRanges, type Range } from '@tiptap/core'
import { isHistoryTransaction } from '@tiptap/pm/history'
import type { Node } from '@tiptap/pm/model'
import type { EditorState, Transaction } from '@tiptap/pm/state'

const NOT_TEXT = '\ufffc'
const SLASH = '/'

export const textIn = (doc: Node, { from, to }: Range) => doc.textBetween(from, to, undefined, NOT_TEXT)

function firstSlashInLine({ selection: { $from } }: EditorState): number | null {
  if (!$from.parent.isTextblock || $from.parent.type.spec.code) return null
  const written = $from.parent.textBetween(0, $from.parentOffset, undefined, NOT_TEXT)
  const at = written.search(/\S/)
  return written[at] === SLASH ? $from.start() + at : null
}

function slashJustTyped(tr: Transaction, state: EditorState): Range | null {
  if (!tr.docChanged || !state.selection.empty || tr.getMeta('uiEvent') || isHistoryTransaction(tr)) return null
  const from = firstSlashInLine(state)
  if (from === null) return null
  const lineStart = state.selection.$from.start()
  const typed = getChangedRanges(tr).some(
    ({ newRange }) => newRange.from >= lineStart && newRange.from <= from && from < newRange.to,
  )
  return typed ? { from, to: state.selection.from } : null
}

function withTypedAfter(previous: Range, { mapping }: Transaction, state: EditorState): Range | null {
  const from = mapping.map(previous.from)
  const to = mapping.map(previous.to)
  const { selection } = state
  const caretInside = from < selection.from && selection.to <= to
  return caretInside && to <= selection.$from.end() && firstSlashInLine(state) === from ? { from, to } : null
}

export function typedSlash(previous: Range | null, tr: Transaction, state: EditorState): Range | null {
  return (previous && withTypedAfter(previous, tr, state)) ?? slashJustTyped(tr, state)
}
