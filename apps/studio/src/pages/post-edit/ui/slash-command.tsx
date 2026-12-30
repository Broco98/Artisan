import { flip, size, type Middleware } from '@floating-ui/dom'
import { Extension } from '@tiptap/core'
import { PluginKey, type EditorState } from '@tiptap/pm/state'
import { ReactRenderer } from '@tiptap/react'
import Suggestion, { exitSuggestion, type SuggestionProps } from '@tiptap/suggestion'
import { useEffect, useImperativeHandle, useRef, useState, type MouseEvent, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '@/shared/i18n'
import { Command, CommandGroup, CommandItem, CommandList } from '@/shared/ui/command'
import { blocksNamed, canInsertHere, grouped, insertHere, type Block } from './blocks'
import { TypedKey } from './typed-key'

function startsLine(state: EditorState, position: number): boolean {
  const { parent, parentOffset } = state.doc.resolve(position)
  return !parent.type.spec.code && parent.textBetween(0, parentOffset, undefined, '\ufffc').trim() === ''
}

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

const slashKey = new PluginKey('slashCommand')

export const SlashCommand = Extension.create({
  name: 'slashCommand',

  addProseMirrorPlugins() {
    return [
      Suggestion<Block, Block>({
        editor: this.editor,
        pluginKey: slashKey,
        char: '/',
        allowSpaces: true,
        decorationClass: 'slash-typed',
        decorationContent: i18n.t('postEdit.slash.search'),
        flip: false,
        floatingUi: {
          strategy: 'fixed',
          middleware: [measureWithoutLimit, flip({ padding: SCREEN_EDGE }), fitInScreen],
        },
        allow: ({ state, range }) => startsLine(state, range.from),
        shouldShow: ({ query }) => blocksNamed(query).length > 0,
        items: ({ editor, query }) => blocksNamed(query).filter((block) => canInsertHere(editor, block)),
        command: ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run()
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
