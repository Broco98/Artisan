import { Extension, type Editor } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import { keydownHandler } from '@tiptap/pm/keymap'
import { NodeSelection, Plugin, PluginKey, Selection, TextSelection, type Transaction } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import { BlockSelection } from './block-selection'
import { blockAround, blockAt, blocksIn, endOf, firstLineIn, isParent, type PlacedBlock } from './block-tree'
import {
  copyBlocks,
  indentBlocks,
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

function writeInChosen(editor: Editor) {
  const { doc, tr, selection } = editor.state
  if (!(selection instanceof BlockSelection)) return
  const [block] = selection.blocks
  const line = firstLineIn(block)
  if (block.node.isAtom) tr.setSelection(NodeSelection.create(doc, block.pos))
  else tr.setSelection(Selection.near(doc.resolve(endOf(line) - 1), -1))
  editor.view.dispatch(tr.scrollIntoView())
  focusOn(editor)
}

export function leaveChosen(editor: Editor) {
  const { doc, tr, selection } = editor.state
  if (selection instanceof BlockSelection) editor.view.dispatch(tr.setSelection(Selection.near(doc.resolve(selection.to), -1)))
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

function backFromInside(editor: Editor): boolean {
  const { selection, tr } = editor.state
  if (selection.$from.parentOffset > 0 || !cursorInWords(editor)) return false
  const [block] = chosenBlocks(editor)
  const { name } = block.node.type
  if (name === 'nested') {
    const above = joinWithAbove(tr, block)
    if (!above) return false
    writeInFirstLine(tr, above.pos, above.offset)
    undoneAtOnce(editor, tr)
    return true
  }
  if (isParent(block.node) || name === 'heading')
    return changeAroundCursor(editor, (tr, blocks) => turnBlocks(tr, blocks, 'paragraph'))
  return isInside(selection) && isLastInside(selection) && changeAroundCursor(editor, outdentBlocks)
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
      Tab: () => cursorInWords(editor) && changeAroundCursor(editor, indentBlocks),
      'Shift-Tab': () => cursorInWords(editor) && changeAroundCursor(editor, outdentBlocks),
      'Mod-a': () => chooseAllStepByStep(editor),
    }
  },
})

export const InsideKeys = Extension.create({
  name: 'insideKeys',

  addKeyboardShortcuts() {
    return { Enter: () => enterInside(this.editor) }
  },
})
