import { isNodeSelection, type Editor } from '@tiptap/core'
import { CellSelection } from '@tiptap/pm/tables'
import { useEditorState } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import {
  BetweenHorizontalEnd,
  BetweenVerticalEnd,
  Check,
  ChevronDown,
  Code,
  Columns3,
  Grid2x2X,
  Link,
  PanelLeft,
  PanelTop,
  Plus,
  Rows3,
  Unlink,
} from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useMediaQuery } from '@/shared/lib/use-media-query'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/shared/ui/menu'
import { BlockMenu } from './block-menu'
import { TEXT_BLOCKS, blockAround, turnInto, writingBlockPosition } from './blocks'
import { isAllowedLink } from './post-extensions'

export function Toolbar({ editor }: { editor: Editor }) {
  const touching = useMediaQuery('(hover: none), (max-width: 720px)')
  return touching ? <KeyboardToolbar editor={editor} /> : <SelectionToolbar editor={editor} />
}

function KeyboardToolbar({ editor }: { editor: Editor }) {
  const { t } = useTranslation()
  const [linkOpen, setLinkOpen] = useState(false)
  const inTable = useEditorState({ editor, selector: ({ editor }) => editor.isActive('table') })
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const stayAboveKeyboard = () => {
      const covered = window.innerHeight - viewport.height - viewport.offsetTop
      strip.current?.style.setProperty('--keyboard', `${Math.max(0, covered)}px`)
    }
    stayAboveKeyboard()
    viewport.addEventListener('resize', stayAboveKeyboard)
    viewport.addEventListener('scroll', stayAboveKeyboard)
    return () => {
      viewport.removeEventListener('resize', stayAboveKeyboard)
      viewport.removeEventListener('scroll', stayAboveKeyboard)
    }
  }, [])
  return createPortal(
    <div ref={strip} className="keyboard-tools">
      {linkOpen && <LinkForm editor={editor} onDone={() => setLinkOpen(false)} />}
      {inTable && <TableTools editor={editor} className="tooling" />}
      <div role="toolbar" aria-label={t('postEdit.toolbar.label')} className="tooling">
        <BlockMenu
          editor={editor}
          label={t('postEdit.toolbar.addBlock')}
          className="tool insert"
          position={() => writingBlockPosition(editor)}
        >
          <Plus />
          {t('postEdit.toolbar.block')}
        </BlockMenu>
        <span aria-hidden className="gap" />
        <HeadingTools editor={editor} />
        <span aria-hidden className="gap" />
        <MarkTools editor={editor} linkOpen={linkOpen} openLink={() => setLinkOpen((open) => !open)} />
      </div>
    </div>,
    document.body,
  )
}

const ABOVE_SELECTION = { placement: 'top-start', offset: 8, shift: { padding: 8 }, flip: { padding: 64 } } as const
const ABOVE_TABLE = { placement: 'top-end', offset: 4, shift: { padding: 8 }, flip: { padding: 64 } } as const

const FORMATTING = 'formatting'

function SelectionToolbar({ editor }: { editor: Editor }) {
  const { t } = useTranslation()
  const [linkOpen, setLinkOpen] = useState(false)
  const [formatting, setFormatting] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    editor.commands.setMeta(FORMATTING, 'updatePosition')
  }, [editor, linkOpen])
  const choosingBlock = useRef(false)
  return (
    <>
      <BubbleMenu
        ref={setFormatting}
        editor={editor}
        pluginKey={FORMATTING}
        role="toolbar"
        aria-label={t('postEdit.toolbar.label')}
        className="floating-tools"
        updateDelay={100}
        options={{ ...ABOVE_SELECTION, onHide: () => setLinkOpen(false) }}
        shouldShow={({ editor, element, view, state, from, to }) => {
          const writing = view.hasFocus() || element.contains(document.activeElement) || choosingBlock.current
          const { selection } = state
          const wholeBlockOrCells = isNodeSelection(selection) || selection instanceof CellSelection
          const chosen = !wholeBlockOrCells && state.doc.textBetween(from, to).trim() !== ''
          return writing && chosen && editor.isEditable && !editor.isActive('codeBlock')
        }}
      >
        {linkOpen ? (
          <LinkForm editor={editor} onDone={() => setLinkOpen(false)} />
        ) : (
          <>
            <BlockKind
              editor={editor}
              stayInside={formatting}
              onOpenChange={(open) => (choosingBlock.current = open)}
            />
            <span aria-hidden className="gap" />
            <MarkTools editor={editor} linkOpen={false} openLink={() => setLinkOpen(true)} />
          </>
        )}
      </BubbleMenu>
      <BubbleMenu
        editor={editor}
        className="floating-tools"
        updateDelay={0}
        options={ABOVE_TABLE}
        getReferencedVirtualElement={() => tableAround(editor)}
        shouldShow={({ editor, element, view, state }) => {
          const writing = view.hasFocus() || element.contains(document.activeElement)
          const textChosen = !state.selection.empty && !(state.selection instanceof CellSelection)
          return writing && !textChosen && editor.isEditable && editor.isActive('table')
        }}
      >
        <TableTools editor={editor} />
      </BubbleMenu>
    </>
  )
}

function tableAround(editor: Editor): Element | null {
  const { node } = editor.view.domAtPos(editor.state.selection.from)
  const element = node instanceof Element ? node : node.parentElement
  return element?.closest('.tableWrapper') ?? null
}

function BlockKind({
  editor,
  stayInside,
  onOpenChange,
}: {
  editor: Editor
  stayInside: HTMLElement | null
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const current = useEditorState({ editor, selector: ({ editor }) => blockAround(editor).id })
  return (
    <Menu onOpenChange={onOpenChange}>
      <MenuTrigger className="tool kind" aria-label={t('postEdit.toolbar.turnInto')} title={t('postEdit.toolbar.turnInto')}>
        {t(`postEdit.blocks.${current}`)}
        <ChevronDown />
      </MenuTrigger>
      <MenuContent
        container={stayInside}
        align="start"
        aria-label={t('postEdit.toolbar.turnInto')}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          editor.view.focus()
        }}
      >
        {TEXT_BLOCKS.map((block) => (
          <MenuItem key={block.id} onSelect={() => turnInto(editor, block)}>
            <block.icon />
            {t(`postEdit.blocks.${block.id}`)}
            {block.id === current && <Check className="ml-auto" />}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  )
}

const LEVELS = [1, 2, 3] as const

function HeadingTools({ editor }: { editor: Editor }) {
  const { t } = useTranslation()
  const level = useEditorState({
    editor,
    selector: ({ editor }) => LEVELS.find((level) => editor.isActive('heading', { level })),
  })
  return LEVELS.map((each) => (
    <ToolButton
      key={each}
      label={t(`postEdit.toolbar.heading${each}`)}
      pressed={level === each}
      onClick={() => editor.chain().focus().toggleHeading({ level: each }).run()}
    >
      H{each}
    </ToolButton>
  ))
}

function MarkTools({ editor, linkOpen, openLink }: { editor: Editor; linkOpen: boolean; openLink: () => void }) {
  const { t } = useTranslation()
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      underline: editor.isActive('underline'),
      strike: editor.isActive('strike'),
      code: editor.isActive('code'),
      link: editor.isActive('link'),
    }),
  })
  const chain = () => editor.chain().focus()
  return (
    <>
      <ToolButton label={t('postEdit.toolbar.bold')} pressed={active.bold} onClick={() => chain().toggleBold().run()}>
        <b>B</b>
      </ToolButton>
      <ToolButton label={t('postEdit.toolbar.italic')} pressed={active.italic} onClick={() => chain().toggleItalic().run()}>
        <i>I</i>
      </ToolButton>
      <ToolButton label={t('postEdit.toolbar.underline')} pressed={active.underline} onClick={() => chain().toggleUnderline().run()}>
        <u>U</u>
      </ToolButton>
      <ToolButton label={t('postEdit.toolbar.strike')} pressed={active.strike} onClick={() => chain().toggleStrike().run()}>
        <s>S</s>
      </ToolButton>
      <ToolButton label={t('postEdit.toolbar.code')} pressed={active.code} onClick={() => chain().toggleCode().run()}>
        <Code />
      </ToolButton>
      <ToolButton label={t('postEdit.toolbar.link')} pressed={active.link || linkOpen} onClick={openLink}>
        <Link />
      </ToolButton>
    </>
  )
}

function ToolButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string
  pressed?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" className="tool" aria-label={label} aria-pressed={pressed} title={label} onClick={onClick}>
      {children}
    </button>
  )
}

function TableTools({ editor, className = 'table-tools' }: { editor: Editor; className?: string }) {
  const { t } = useTranslation()
  const chain = () => editor.chain().focus()
  return (
    <div role="toolbar" aria-label={t('postEdit.table.label')} className={className}>
      <ToolButton label={t('postEdit.table.addRowAfter')} onClick={() => chain().addRowAfter().run()}>
        <BetweenHorizontalEnd />
      </ToolButton>
      <ToolButton label={t('postEdit.table.addColumnAfter')} onClick={() => chain().addColumnAfter().run()}>
        <BetweenVerticalEnd />
      </ToolButton>
      <ToolButton label={t('postEdit.table.deleteRow')} onClick={() => chain().deleteRow().run()}>
        <Rows3 />
      </ToolButton>
      <ToolButton label={t('postEdit.table.deleteColumn')} onClick={() => chain().deleteColumn().run()}>
        <Columns3 />
      </ToolButton>
      <ToolButton label={t('postEdit.table.toggleHeaderRow')} onClick={() => chain().toggleHeaderRow().run()}>
        <PanelTop />
      </ToolButton>
      <ToolButton label={t('postEdit.table.toggleHeaderColumn')} onClick={() => chain().toggleHeaderColumn().run()}>
        <PanelLeft />
      </ToolButton>
      <ToolButton label={t('postEdit.table.delete')} onClick={() => chain().deleteTable().run()}>
        <Grid2x2X />
      </ToolButton>
    </div>
  )
}

function LinkForm({ editor, onDone }: { editor: Editor; onDone: () => void }) {
  const { t } = useTranslation()
  const [href, setHref] = useState(() => (editor.getAttributes('link').href as string | undefined) ?? '')
  const [invalid, setInvalid] = useState(false)

  function apply(event: FormEvent) {
    event.preventDefault()
    const value = href.trim()
    const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(value)
    const url = hasScheme ? value : `https://${value}`
    if (!isAllowedLink(url)) {
      setInvalid(true)
      return
    }
    if (editor.state.selection.empty && !editor.isActive('link')) {
      editor
        .chain()
        .focus()
        .insertContent({ type: 'text', text: value, marks: [{ type: 'link', attrs: { href: url } }] })
        .run()
    } else {
      editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
    }
    onDone()
  }

  function remove() {
    editor.chain().focus().extendMarkRange('link').unsetLink().run()
    onDone()
  }

  return (
    <form className="link-form" onSubmit={apply}>
      <div className="flex items-center gap-2">
        <Input
          type="text"
          inputMode="url"
          autoFocus
          aria-label={t('postEdit.link.address')}
          placeholder="https://"
          value={href}
          aria-invalid={invalid}
          onChange={(e) => {
            setHref(e.target.value)
            setInvalid(false)
          }}
        />
        <Button type="submit" disabled={href.trim() === ''}>
          {t('postEdit.link.apply')}
        </Button>
        {editor.isActive('link') && (
          <Button type="button" size="icon-sm" variant="ghost" onClick={remove} aria-label={t('postEdit.link.remove')}>
            <Unlink />
          </Button>
        )}
      </div>
      {invalid && (
        <p role="alert" className="mt-1 text-[13px] text-destructive">
          {t('postEdit.link.invalid')}
        </p>
      )}
    </form>
  )
}
