import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import {
  BetweenHorizontalEnd,
  BetweenVerticalEnd,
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
import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { BlockMenu } from './block-menu'
import { writingBlockPosition } from './blocks'
import { isAllowedLink } from './post-extensions'

export function Toolbar({ editor }: { editor: Editor }) {
  const { t } = useTranslation()
  const [linkOpen, setLinkOpen] = useState(false)
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      heading1: editor.isActive('heading', { level: 1 }),
      heading2: editor.isActive('heading', { level: 2 }),
      heading3: editor.isActive('heading', { level: 3 }),
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      underline: editor.isActive('underline'),
      strike: editor.isActive('strike'),
      code: editor.isActive('code'),
      link: editor.isActive('link'),
      table: editor.isActive('table'),
    }),
  })

  const chain = () => editor.chain().focus()

  return (
    <div className="toolbars">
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
        <ToolButton label={t('postEdit.toolbar.heading1')} pressed={active.heading1} onClick={() => chain().toggleHeading({ level: 1 }).run()}>
          H1
        </ToolButton>
        <ToolButton label={t('postEdit.toolbar.heading2')} pressed={active.heading2} onClick={() => chain().toggleHeading({ level: 2 }).run()}>
          H2
        </ToolButton>
        <ToolButton label={t('postEdit.toolbar.heading3')} pressed={active.heading3} onClick={() => chain().toggleHeading({ level: 3 }).run()}>
          H3
        </ToolButton>
        <span aria-hidden className="gap" />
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
        <ToolButton label={t('postEdit.toolbar.link')} pressed={active.link || linkOpen} onClick={() => setLinkOpen((open) => !open)}>
          <Link />
        </ToolButton>
      </div>
      {active.table && <TableTools editor={editor} />}
      {linkOpen && <LinkForm editor={editor} onDone={() => setLinkOpen(false)} />}
    </div>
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

function TableTools({ editor }: { editor: Editor }) {
  const { t } = useTranslation()
  const chain = () => editor.chain().focus()
  return (
    <div role="toolbar" aria-label={t('postEdit.table.label')} className="tooling">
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
