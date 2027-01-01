import { flip, size, type Middleware } from '@floating-ui/dom'
import { Extension, type Editor } from '@tiptap/core'
import { Plugin, PluginKey, type EditorState, type StateField } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { ReactRenderer } from '@tiptap/react'
import Suggestion, { exitSuggestion, type SuggestionProps } from '@tiptap/suggestion'
import { useEffect, useImperativeHandle, useRef, useState, type MouseEvent, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '@/shared/i18n'
import { Command, CommandGroup, CommandItem, CommandList } from '@/shared/ui/command'
import { textIn, typedSlash } from '../lib/typed-slash'
import { blocksNamed, canInsertHere, grouped, insertHere, type Block } from './blocks'
import { TypedKey } from './typed-key'

const SCREEN_EDGE = 8
const OUT_OF_PAGE_FLOW = 'fixed top-0 left-0 z-50'

const measureWithoutLimit: Middleware = {
  name: 'measureWithoutLimit',
  fn: ({ elements, middlewareData }) => {
    if (middlewareData.measureWithoutLimit) return {}
    elements.floating.style.removeProperty('--room')
    return { data: { done: true }, reset: { rects: true } }
  },
}

const fitInScreen = size({
  padding: SCREEN_EDGE,
  apply: ({ availableHeight, elements }) =>
    elements.floating.style.setProperty('--room', `${Math.floor(availableHeight)}px`),
})

const MENU_ANCHOR = 'slash'

type StateOf<T> = T extends Plugin<infer State> ? State : never
type SlashQuery = StateOf<ReturnType<typeof Suggestion>>

const NO_SLASH: SlashQuery = {
  active: false,
  range: { from: 0, to: 0 },
  query: null,
  text: null,
  decorationId: null,
  composing: false,
  dismissedRange: null,
}

const slashKey = new PluginKey<SlashQuery>('slashCommand')

function offered(state: EditorState, query: string): Block[] {
  return blocksNamed(query).filter((block) => canInsertHere(state, block))
}

function slashQuery(editor: Editor): StateField<SlashQuery> {
  return {
    init: () => NO_SLASH,
    apply(tr, previous, _oldState, state) {
      if (tr.getMeta(slashKey)?.exit || !editor.isEditable) return NO_SLASH
      const range = typedSlash(previous.query === null ? null : previous.range, tr, state)
      if (!range) return NO_SLASH
      const text = textIn(state.doc, range)
      const query = text.slice(1)
      const writing = state.selection.empty || editor.view.composing
      return {
        ...NO_SLASH,
        active: writing && offered(state, query).length > 0,
        range,
        query,
        text,
        decorationId: MENU_ANCHOR,
      }
    },
  }
}

function slashDecorations(state: EditorState): DecorationSet | null {
  const { active, range, query, decorationId } = slashKey.getState(state) ?? NO_SLASH
  if (query === null) return null
  const typed = Decoration.inline(range.from, range.to, {
    nodeName: 'span',
    class: 'slash-typed',
    'data-decoration-id': decorationId ?? undefined,
    'data-hint-text': i18n.t('postEdit.slash.search'),
  })
  if (!active || query !== '') return DecorationSet.create(state.doc, [typed])
  const $slash = state.doc.resolve(range.from)
  const waiting = Decoration.node($slash.before(), $slash.after(), { 'data-slash-waiting': '' })
  return DecorationSet.create(state.doc, [waiting, typed])
}

export const SlashCommand = Extension.create({
  name: 'slashCommand',

  addProseMirrorPlugins() {
    const { spec } = Suggestion<Block, Block>({
      editor: this.editor,
      pluginKey: slashKey,
      flip: false,
      floatingUi: {
        strategy: 'fixed',
        middleware: [measureWithoutLimit, flip({ padding: SCREEN_EDGE }), fitInScreen],
      },
      items: ({ editor, query }) => offered(editor.state, query),
      command: ({ editor, props }) => {
        const slash = slashKey.getState(editor.state)
        if (!slash?.active) return
        editor.chain().focus().deleteRange(slash.range).run()
        insertHere(editor, props)
      },
      render: () => {
        let renderer: ReactRenderer<SlashMenuHandle, SlashMenuProps> | undefined
        let unmount: (() => void) | undefined
        return {
          onStart: (props) => {
            renderer = new ReactRenderer(SlashMenu, { props, editor: props.editor, className: OUT_OF_PAGE_FLOW })
            unmount = props.mount(renderer.element)
          },
          onUpdate: (props) => renderer?.updateProps(props),
          onKeyDown: ({ event }) => renderer?.ref?.onKeyDown(event) ?? false,
          onExit: () => {
            unmount?.()
            renderer?.destroy()
            renderer = undefined
          },
        }
      },
    })
    return [
      new Plugin({
        ...spec,
        state: slashQuery(this.editor),
        props: { ...spec.props, decorations: slashDecorations },
      }),
    ]
  },
})

type SlashMenuProps = SuggestionProps<Block, Block>

interface SlashMenuHandle {
  onKeyDown: (event: KeyboardEvent) => boolean
}

function SlashMenu({ editor, items, command, ref }: SlashMenuProps & { ref?: Ref<SlashMenuHandle> }) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState(0)
  useEffect(() => setSelected(0), [items])

  useImperativeHandle(
    ref,
    () => ({
      onKeyDown: (event) => {
        if (items.length === 0) return false
        switch (event.key) {
          case 'ArrowDown':
            setSelected((i) => (i + 1) % items.length)
            return true
          case 'ArrowUp':
            setSelected((i) => (i + items.length - 1) % items.length)
            return true
          case 'Enter':
          case 'Tab':
            command(items[Math.min(selected, items.length - 1)])
            return true
          default:
            return false
        }
      },
    }),
    [items, selected, command],
  )

  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (selected === 0) list.current?.scrollTo({ top: 0 })
    else list.current?.querySelectorAll('[cmdk-item]')[selected]?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  const keepEditorFocus = (e: MouseEvent) => e.preventDefault()

  if (items.length === 0) return null
  return (
    <Command
      data-slash-menu
      label={t('postEdit.slash.label')}
      shouldFilter={false}
      value={items[selected]?.id ?? ''}
      onValueChange={(id) => setSelected(Math.max(0, items.findIndex((item) => item.id === id)))}
      onMouseDown={keepEditorFocus}
      className="block-choices"
    >
      <CommandList ref={list}>
        {grouped(items).map((group) => (
          <CommandGroup key={group.id} heading={t(`postEdit.blockGroups.${group.id}`)}>
            {group.blocks.map((block) => (
              <CommandItem key={block.id} value={block.id} onSelect={() => command(block)}>
                <block.icon />
                {t(`postEdit.blocks.${block.id}`)}
                <TypedKey typed={block.typed} />
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
      <button type="button" className="close-choices" onClick={() => exitSuggestion(editor.view, slashKey)}>
        {t('postEdit.slash.close')}
        <TypedKey typed="esc" />
      </button>
    </Command>
  )
}
