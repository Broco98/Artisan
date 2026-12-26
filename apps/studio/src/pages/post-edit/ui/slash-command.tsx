import { flip, size, type Middleware } from '@floating-ui/dom'
import { Extension } from '@tiptap/core'
import { PluginKey, type EditorState } from '@tiptap/pm/state'
import { ReactRenderer } from '@tiptap/react'
import Suggestion, { type SuggestionProps } from '@tiptap/suggestion'
import { useEffect, useImperativeHandle, useState, type MouseEvent, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Command, CommandItem, CommandList } from '@/shared/ui/command'
import { blocksNamed, canInsertHere, type Block } from './blocks'
import { TypedKey } from './typed-key'

function startsLine(state: EditorState, position: number): boolean {
  const { parent, parentOffset } = state.doc.resolve(position)
  return !parent.type.spec.code && parent.textBetween(0, parentOffset, undefined, '\ufffc').trim() === ''
}

const SCREEN_EDGE = 8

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
        flip: false,
        floatingUi: { middleware: [measureWithoutLimit, flip({ padding: SCREEN_EDGE }), fitInScreen] },
        allow: ({ state, range }) => startsLine(state, range.from),
        shouldShow: ({ query }) => blocksNamed(query).length > 0,
        items: ({ editor, query }) => blocksNamed(query).filter((block) => canInsertHere(editor, block)),
        command: ({ editor, range, props }) => {
          props.insert(editor.chain().focus().deleteRange(range)).run()
        },
        render: () => {
          let renderer: ReactRenderer<SlashMenuHandle, SlashMenuProps> | undefined
          let unmount: (() => void) | undefined
          return {
            onStart: (props) => {
              renderer = new ReactRenderer(SlashMenu, { props, editor: props.editor, className: 'z-50' })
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

const ONE_COLUMN = 6

type SlashMenuProps = SuggestionProps<Block, Block>

interface SlashMenuHandle {
  onKeyDown: (event: KeyboardEvent) => boolean
}

function SlashMenu({ items, command, ref }: SlashMenuProps & { ref?: Ref<SlashMenuHandle> }) {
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

  useEffect(() => {
    document.querySelector('[data-slash-menu] [data-selected=true]')?.scrollIntoView({ block: 'nearest' })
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
      className="max-h-(--room)"
    >
      <CommandList className={items.length > ONE_COLUMN ? 'block-choices' : 'w-60'}>
        {items.map((item) => (
          <CommandItem key={item.id} value={item.id} onSelect={() => command(item)}>
            <item.icon />
            {t(`postEdit.blocks.${item.id}`)}
            <TypedKey typed={item.typed} />
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  )
}
