import { Extension, type Editor } from '@tiptap/core'
import { GapCursor } from '@tiptap/pm/gapcursor'
import { closeHistory } from '@tiptap/pm/history'
import { keydownHandler } from '@tiptap/pm/keymap'
import type { ResolvedPos } from '@tiptap/pm/model'
import { NodeSelection, Plugin, PluginKey, Selection, TextSelection, type Transaction } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import { BlockSelection, ratherThanNodeSelection } from './block-selection'
import {
  blockAround,
  blockAt,
  blocksIn,
  endOf,
  firstLineIn,
  isList,
  isParent,
  lastLineOf,
  type PlacedBlock,
} from './block-tree'
import {
  copyBlocks,
  deleteBlocks,
  holdsText,
  holdsWords,
  indentBlocks,
  joinLines,
  joinWithAbove,
  moveBlocks,
  outdentBlocks,
  placeAbove,
  placeBelow,
  turnBlocks,
  type BlockSpan,
  type TextBlockId,
} from './change-blocks'

export function chosenBlocks(editor: Editor): PlacedBlock[] {
  const { selection } = editor.state
  if (selection instanceof BlockSelection) return selection.blocks
  const block = blockAround(selection.$from)
  return block ? [block] : []
}

function focusOn({ view }: Editor) {
  view.focus()
  if (document.activeElement !== view.dom) view.dom.focus({ preventScroll: true })
}

export function chooseBlocks(editor: Editor, anchor: number, head = anchor) {
  const { view, state } = editor
  view.dispatch(state.tr.setSelection(BlockSelection.create(state.doc, anchor, head)))
  focusOn(editor)
}

function chooseSpan(tr: Transaction, span: BlockSpan | null) {
  if (span) tr.setSelection(BlockSelection.create(tr.doc, span.first, span.last))
}

export function undoneAtOnce(editor: Editor, tr: Transaction) {
  editor.view.dispatch(closeHistory(tr).scrollIntoView())
  editor.view.dispatch(closeHistory(editor.state.tr))
}

export function changeChosen(editor: Editor, change: (tr: Transaction, blocks: PlacedBlock[]) => BlockSpan | null) {
  const { tr } = editor.state
  chooseSpan(tr, change(tr, chosenBlocks(editor)))
  if (tr.docChanged) undoneAtOnce(editor, tr)
  focusOn(editor)
}

export function duplicateChosen(editor: Editor) {
  changeChosen(editor, (tr, blocks) => copyBlocks(tr, blocks, endOf(blocks[blocks.length - 1])))
}

export function turnChosen(editor: Editor, id: TextBlockId) {
  changeChosen(editor, (tr, blocks) => turnBlocks(tr, blocks, id))
}

export function deleteChosen(editor: Editor) {
  undoneAtOnce(editor, editor.state.tr.deleteSelection())
  focusOn(editor)
}

function moveChosen(editor: Editor, direction: 'up' | 'down') {
  const { doc, selection } = editor.state
  const blocks = chosenBlocks(editor)
  const last = blocks.at(-1)
  if (!last) return
  const to = direction === 'up' ? placeAbove(doc, blocks[0].pos) : placeBelow(doc, endOf(last))
  if (to === null) return
  const cursor = selection instanceof BlockSelection ? null : selection.from - blocks[0].pos
  const { tr } = editor.state
  const span = moveBlocks(tr, blocks, to)
  if (span && cursor !== null) tr.setSelection(Selection.near(tr.doc.resolve(span.first + cursor)))
  else chooseSpan(tr, span)
  undoneAtOnce(editor, tr)
}

function chooseBeside(editor: Editor, step: -1 | 1, keepAnchor: boolean) {
  const { doc, selection } = editor.state
  if (!(selection instanceof BlockSelection)) return
  const all = blocksIn(doc)
  const from = all.findIndex(({ pos }) => pos === selection.headBlock)
  const next = all[from + step] ?? all[from]
  chooseBlocks(editor, keepAnchor ? selection.anchorBlock : next.pos, next.pos)
  const row = editor.view.nodeDOM(next.pos)
  if (row instanceof Element) row.scrollIntoView({ block: 'nearest' })
}

function writeBelow(tr: Transaction, block: PlacedBlock) {
  const below = endOf(block)
  const { paragraph } = tr.doc.type.schema.nodes
  if (tr.doc.nodeAt(below)?.type !== paragraph) tr.insert(below, paragraph.create())
  tr.setSelection(TextSelection.create(tr.doc, below + 1))
}

function writeInChosen(editor: Editor) {
  const { doc, tr, selection } = editor.state
  if (!(selection instanceof BlockSelection)) return
  const [block] = selection.blocks
  const line = firstLineIn(block)
  if (block.node.isAtom) writeBelow(tr, block)
  else tr.setSelection(Selection.near(doc.resolve(endOf(line) - 1), -1))
  editor.view.dispatch(tr.scrollIntoView())
  focusOn(editor)
}

export function leaveChosen(editor: Editor) {
  const { doc, tr, selection } = editor.state
  if (!(selection instanceof BlockSelection)) return
  const $end = doc.resolve(selection.to)
  const words = Selection.findFrom($end, -1, true) ?? Selection.findFrom($end, 1, true)
  if (words) editor.view.dispatch(tr.setSelection(words))
}

function chooseAllStepByStep(editor: Editor): boolean {
  const { selection, doc, tr } = editor.state
  const { $from, $to } = selection
  const wholeLine = $from.parent === $to.parent && $from.parentOffset === 0 && $to.pos === $to.end()
  if ($from.parent.isTextblock && !wholeLine && $from.sameParent($to)) {
    editor.view.dispatch(tr.setSelection(TextSelection.create(doc, $from.start(), $from.end())))
    return true
  }
  const all = blocksIn(doc)
  chooseBlocks(editor, all[0].pos, all[all.length - 1].pos)
  return true
}

type ChangeBlocks = (tr: Transaction, blocks: PlacedBlock[]) => BlockSpan | null

function writeInFirstLine(tr: Transaction, pos: number, offset: number) {
  const block = blockAt(tr.doc, pos)
  if (!block) return
  const line = firstLineIn(block)
  tr.setSelection(Selection.near(tr.doc.resolve(Math.min(line.pos + 1 + offset, endOf(line) - 1))))
}

function changeAroundCursor(editor: Editor, change: ChangeBlocks): boolean {
  const { tr, selection } = editor.state
  const { parentOffset } = selection.$from
  const span = change(tr, chosenBlocks(editor))
  if (!span) return false
  writeInFirstLine(tr, span.first, parentOffset)
  undoneAtOnce(editor, tr)
  return true
}

function turnAroundCursor(editor: Editor, id: TextBlockId) {
  changeAroundCursor(editor, (tr, blocks) => turnBlocks(tr, blocks, id))
}

function cursorInWords({ state }: Editor): boolean {
  const { $from, empty } = state.selection
  const block = blockAround($from)
  return empty && block !== null && !$from.parent.type.spec.code && firstLineIn(block).node === $from.parent
}

function isInside({ $from }: Selection): boolean {
  return $from.depth > 1 && isParent($from.node(-1)) && $from.index(-1) > 0
}

const isLastInside = ({ $from }: Selection) => $from.index(-1) === $from.node(-1).childCount - 1

function cutBeside($pos: ResolvedPos, side: -1 | 1): ResolvedPos | null {
  if ($pos.parent.type.spec.isolating) return null
  for (let depth = $pos.depth - 1; depth >= 0; depth -= 1) {
    const parent = $pos.node(depth)
    const index = $pos.index(depth)
    const hasNeighbour = side < 0 ? index > 0 : index + 1 < parent.childCount
    if (hasNeighbour) return $pos.doc.resolve(side < 0 ? $pos.before(depth + 1) : $pos.after(depth + 1))
    if (parent.type.spec.isolating) return null
  }
  return null
}

const isEmptyLine = ({ node }: PlacedBlock) => node.type.name === 'paragraph' && node.content.size === 0

function chooseInsteadOfDeleting(editor: Editor, pos: number, from: PlacedBlock): boolean {
  const { tr } = editor.state
  if (!blockAt(tr.doc, pos)) return false
  if (isEmptyLine(from)) deleteBlocks(tr, from.pos, endOf(from))
  tr.setSelection(BlockSelection.create(tr.doc, tr.mapping.map(pos)))
  if (tr.docChanged) undoneAtOnce(editor, tr)
  else editor.view.dispatch(tr)
  focusOn(editor)
  return true
}

function backOntoLineAbove(editor: Editor, block: PlacedBlock): boolean {
  const { doc, tr } = editor.state
  const { nodeBefore } = doc.resolve(block.pos)
  if (!nodeBefore) return false
  const above = { pos: block.pos - nodeBefore.nodeSize, node: nodeBefore }
  const plainLineAbove = !isList(nodeBefore) && !isParent(nodeBefore) && holdsText(above)
  if (plainLineAbove) return false
  const line = lastLineOf(above)
  if (!holdsWords(line.node)) return chooseInsteadOfDeleting(editor, line.pos, block)
  const joinedAt = joinLines(tr, line, block)
  tr.setSelection(TextSelection.create(tr.doc, joinedAt))
  undoneAtOnce(editor, tr)
  return true
}

function backFromInside(editor: Editor): boolean {
  const { selection, tr } = editor.state
  if (selection.$from.parentOffset > 0 || !cursorInWords(editor)) return false
  const [block] = chosenBlocks(editor)
  const { name } = block.node.type
  if (name === 'nested') {
    const above = joinWithAbove(tr, block)
    if (!above) return backOntoLineAbove(editor, block)
    writeInFirstLine(tr, above.pos, above.offset)
    undoneAtOnce(editor, tr)
    return true
  }
  if (isParent(block.node) || name === 'heading')
    return changeAroundCursor(editor, (tr, blocks) => turnBlocks(tr, blocks, 'paragraph'))
  if (isInside(selection) && isLastInside(selection) && changeAroundCursor(editor, outdentBlocks)) return true
  return backOntoLineAbove(editor, block)
}

function pullLineBelow(editor: Editor): boolean {
  const { doc, selection, tr } = editor.state
  const { $from } = selection
  const line = $from.parent
  if (!selection.empty || !line.isTextblock || $from.parentOffset < line.content.size) return false
  const $cut = cutBeside($from, 1)
  const after = $cut?.nodeAfter
  if (!$cut || !after) return false
  const below = blockAt(doc, isList(after) ? $cut.pos + 1 : $cut.pos)
  if (!below) return false
  const here = blockAround($from)
  if (!holdsText(below)) return here !== null && chooseInsteadOfDeleting(editor, below.pos, here)
  const { nodeBefore } = $cut
  const plainLines = !isParent(below.node) && !(nodeBefore && (isList(nodeBefore) || isParent(nodeBefore)))
  if (plainLines || !holdsWords(line) || !holdsWords(firstLineIn(below).node)) return false
  const adopted = isParent(below.node) ? joinWithAbove(tr, below) : null
  if (adopted) writeInFirstLine(tr, adopted.pos, adopted.offset)
  else {
    const joinedAt = joinLines(tr, { pos: $from.before(), node: line }, below)
    tr.setSelection(TextSelection.create(tr.doc, joinedAt))
  }
  undoneAtOnce(editor, tr)
  return true
}

type Way = 'up' | 'down' | 'left' | 'right'

function passBlocksWithoutWords(editor: Editor, way: Way): boolean {
  const { state, view } = editor
  const { doc, selection } = state
  if (!(selection instanceof TextSelection) || !selection.empty || !view.endOfTextblock(way)) return false
  const step = way === 'up' || way === 'left' ? -1 : 1
  const { $head } = selection
  const beside = Selection.findFrom(doc.resolve(step < 0 ? $head.before() : $head.after()), step)
  if (!(beside instanceof NodeSelection)) return false
  const $far = step < 0 ? beside.$from : beside.$to
  const beyond = Selection.findFrom($far, step, true) ?? (step < 0 && $far.depth === 0 ? new GapCursor($far) : null)
  if (!beyond) return false
  view.dispatch(state.tr.setSelection(beyond).scrollIntoView())
  return true
}

function enterInside(editor: Editor): boolean {
  const { selection } = editor.state
  const { parent } = selection.$from
  if (!selection.empty || !isInside(selection) || parent.type.name !== 'paragraph') return false
  if (parent.content.size === 0 && isLastInside(selection)) return changeAroundCursor(editor, outdentBlocks)
  return editor.commands.splitBlock()
}

const TURN_KEYS: Record<string, TextBlockId> = {
  'Mod-Alt-0': 'paragraph',
  'Mod-Alt-1': 'heading1',
  'Mod-Alt-2': 'heading2',
  'Mod-Alt-3': 'heading3',
  'Mod-Alt-5': 'bulletList',
  'Mod-Alt-6': 'orderedList',
  'Mod-Alt-8': 'codeBlock',
}

function caretStaysInBody({ state }: Editor): boolean {
  return state.selection.empty
}

function keysForChosen(editor: Editor) {
  const done = (act: () => void) => () => {
    act()
    return true
  }
  const turning = Object.entries(TURN_KEYS).map(([key, id]) => [key, done(() => turnChosen(editor, id))] as const)
  return keydownHandler({
    ...Object.fromEntries(turning),
    Escape: done(() => leaveChosen(editor)),
    Enter: done(() => writeInChosen(editor)),
    Backspace: done(() => deleteChosen(editor)),
    Delete: done(() => deleteChosen(editor)),
    ArrowUp: done(() => chooseBeside(editor, -1, false)),
    ArrowDown: done(() => chooseBeside(editor, 1, false)),
    'Shift-ArrowUp': done(() => chooseBeside(editor, -1, true)),
    'Shift-ArrowDown': done(() => chooseBeside(editor, 1, true)),
    'Mod-Shift-ArrowUp': done(() => moveChosen(editor, 'up')),
    'Mod-Shift-ArrowDown': done(() => moveChosen(editor, 'down')),
    'Mod-a': done(() => chooseAllStepByStep(editor)),
    'Mod-d': done(() => duplicateChosen(editor)),
    'Mod-z': done(() => editor.commands.undo()),
    'Mod-Shift-z': done(() => editor.commands.redo()),
    Tab: done(() => changeChosen(editor, indentBlocks)),
    'Shift-Tab': done(() => changeChosen(editor, outdentBlocks)),
  })
}

function takeToClipboard(view: EditorView, event: ClipboardEvent): boolean {
  const { selection } = view.state
  if (!(selection instanceof BlockSelection) || !event.clipboardData) return false
  event.preventDefault()
  const { dom, text } = view.serializeForClipboard(selection.content())
  event.clipboardData.clearData()
  event.clipboardData.setData('text/html', dom.innerHTML)
  event.clipboardData.setData('text/plain', text)
  return true
}

export const BlockKeys = Extension.create({
  name: 'blockKeys',
  priority: 50,

  addKeyboardShortcuts() {
    const { editor } = this
    const done = (act: () => void) => () => {
      act()
      return true
    }
    const turning = Object.entries(TURN_KEYS).map(([key, id]) => [key, done(() => turnAroundCursor(editor, id))] as const)
    return {
      ...Object.fromEntries(turning),
      Escape: () => {
        const block = blockAround(editor.state.selection.$from)
        if (!block || editor.view.composing) return false
        chooseBlocks(editor, block.pos)
        return true
      },
      'Mod-d': done(() => duplicateChosen(editor)),
      'Mod-Shift-ArrowUp': done(() => moveChosen(editor, 'up')),
      'Mod-Shift-ArrowDown': done(() => moveChosen(editor, 'down')),
      Tab: () => caretStaysInBody(editor),
      'Shift-Tab': () => caretStaysInBody(editor),
      ArrowUp: () => passBlocksWithoutWords(editor, 'up'),
      ArrowDown: () => passBlocksWithoutWords(editor, 'down'),
      ArrowLeft: () => passBlocksWithoutWords(editor, 'left'),
      ArrowRight: () => passBlocksWithoutWords(editor, 'right'),
    }
  },

  addProseMirrorPlugins() {
    const { editor } = this
    const handleKey = keysForChosen(editor)
    return [
      new Plugin({
        key: new PluginKey('chosenBlocks'),
        view: () => {
          const editable = editor.options.editable
          return { update: () => void (editor.options.editable = editable) }
        },
        props: {
          editable: ({ selection }) => !(selection instanceof BlockSelection),
          attributes: ({ selection }): Record<string, string> =>
            selection instanceof BlockSelection ? { 'data-choosing-blocks': '', tabindex: '0' } : {},
          decorations: ({ doc, selection }) =>
            selection instanceof BlockSelection
              ? DecorationSet.create(
                  doc,
                  selection.blocks.map((block) => Decoration.node(block.pos, endOf(block), { class: 'chosen-block' })),
                )
              : null,
          handleDOMEvents: {
            keydown: (view, event) => {
              if (!(view.state.selection instanceof BlockSelection) || event.target !== view.dom) return false
              if (!handleKey(view, event)) return false
              event.preventDefault()
              return true
            },
            copy: takeToClipboard,
            cut: (view, event) => {
              if (!takeToClipboard(view, event)) return false
              deleteChosen(editor)
              return true
            },
            paste: (view, event) => {
              if (!(view.state.selection instanceof BlockSelection)) return false
              event.preventDefault()
              const html = event.clipboardData?.getData('text/html')
              const text = event.clipboardData?.getData('text/plain')
              if (html) view.pasteHTML(html, event)
              else if (text) view.pasteText(text, event)
              return true
            },
          },
        },
      }),
    ]
  },
})

export const EarlyBlockKeys = Extension.create({
  name: 'earlyBlockKeys',
  priority: 1000,

  addKeyboardShortcuts() {
    const { editor } = this
    return {
      Backspace: () => backFromInside(editor),
      Delete: () => pullLineBelow(editor),
      Tab: () => cursorInWords(editor) && changeAroundCursor(editor, indentBlocks),
      'Shift-Tab': () => cursorInWords(editor) && changeAroundCursor(editor, outdentBlocks),
      'Mod-a': () => chooseAllStepByStep(editor),
    }
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('blocksChosenWhole'),
        appendTransaction: (_transactions, _before, state) => {
          const rather = ratherThanNodeSelection(state)
          return rather ? state.tr.setSelection(rather) : null
        },
      }),
    ]
  },
})

export const InsideKeys = Extension.create({
  name: 'insideKeys',

  addKeyboardShortcuts() {
    return { Enter: () => enterInside(this.editor) }
  },
})
