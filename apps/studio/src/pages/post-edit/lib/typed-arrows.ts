import { Extension, textInputRule, type InputRule, type InputRuleMatch } from '@tiptap/core'
import type { ResolvedPos } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'

interface TypedArrow {
  typed: string
  arrow: string
  keptWhenEnding: string[]
}

const RIGHT: TypedArrow = { typed: '->', arrow: '→', keptWhenEnding: ['<->', '-->'] }
const LEFT: TypedArrow = { typed: '<-', arrow: '←', keptWhenEnding: ['<<-'] }
const BOTH_WAYS: TypedArrow = { typed: '<->', arrow: '↔', keptWhenEnding: [] }
const CONTINUES_LEFT = ['>', '-']

const textBefore = ($pos: ResolvedPos) => $pos.parent.textBetween(0, $pos.parentOffset, null, '\ufffc')

function isWritingInlineCode(text: string): boolean {
  return (text.split('`').length - 1) % 2 === 1
}

function isInCode({ parent, nodeBefore }: ResolvedPos): boolean {
  return !!parent.type.spec.code || !!nodeBefore?.marks.some((mark) => mark.type.spec.code)
}

function arrowRule({ typed, arrow, keptWhenEnding }: TypedArrow): InputRule {
  const find = (text: string): InputRuleMatch | null => {
    if (!text.endsWith(typed)) return null
    if (keptWhenEnding.some((longer) => text.endsWith(longer))) return null
    if (isWritingInlineCode(text)) return null
    return { index: text.length - typed.length, text: typed }
  }
  return textInputRule({ find, replace: arrow })
}

function retypeAfterLeftArrow(view: EditorView, afterArrow: number, to: number, typed: string): boolean {
  if (view.composing || !CONTINUES_LEFT.includes(typed)) return false
  const { doc, schema, tr } = view.state
  const $afterArrow = doc.resolve(afterArrow)
  const text = textBefore($afterArrow)
  if (!text.endsWith(LEFT.arrow) || isInCode($afterArrow) || isWritingInlineCode(text)) return false

  const start = afterArrow - LEFT.arrow.length
  const at = start + LEFT.typed.length
  view.dispatch(tr.replaceWith(start, to, schema.text(LEFT.typed, $afterArrow.nodeBefore?.marks)))
  const insertTyped = () => view.state.tr.insertText(typed, at).scrollIntoView()
  if (!view.someProp('handleTextInput', (handle) => handle(view, at, at, typed, insertTyped))) view.dispatch(insertTyped())
  return true
}

function retypeComposedAfterLeftArrow(view: EditorView) {
  if (view.isDestroyed || !(view.state.selection instanceof TextSelection)) return
  const { $cursor } = view.state.selection
  if (!$cursor || $cursor.parentOffset < 2) return
  retypeAfterLeftArrow(view, $cursor.pos - 1, $cursor.pos, textBefore($cursor).slice(-1))
}

export const TypedArrows = Extension.create({
  name: 'typedArrows',

  addInputRules() {
    return [RIGHT, LEFT, BOTH_WAYS].map(arrowRule)
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('typedArrows'),
        props: {
          handleTextInput: retypeAfterLeftArrow,
          handleDOMEvents: {
            compositionend: (view) => {
              setTimeout(() => retypeComposedAfterLeftArrow(view))
              return false
            },
          },
        },
      }),
    ]
  },
})
