import type { Editor } from '@tiptap/core'
import { Check, Copy, Repeat2, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuSub, MenuTrigger } from '@/shared/ui/menu'
import { chosenBlocks, deleteChosen, duplicateChosen, turnChosen } from '../lib/block-keys'
import { holdsText, kindOf } from '../lib/change-blocks'
import { TEXT_BLOCKS } from './blocks'

const isApple = /Mac|iP(hone|ad|od)/.test(navigator.platform)

export function BlockActions({
  editor,
  open,
  onOpenChange,
}: {
  editor: Editor
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const blocks = open ? chosenBlocks(editor) : []
  const kinds = new Set(blocks.map((block) => kindOf(editor.state.doc, block)))
  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger asChild>
        <span className="block-menu-place" aria-hidden tabIndex={-1} />
      </MenuTrigger>
      <MenuContent
        align="start"
        aria-label={t('postEdit.blockMenu.label')}
        aria-labelledby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (document.activeElement === document.body) editor.view.dom.focus({ preventScroll: true })
        }}
      >
        {blocks.some(holdsText) && (
          <MenuSub
            trigger={
              <>
                <Repeat2 />
                {t('postEdit.toolbar.turnInto')}
              </>
            }
          >
            {TEXT_BLOCKS.map((block) => (
              <MenuItem key={block.id} onSelect={() => turnChosen(editor, block.id)}>
                <block.icon />
                {t(`postEdit.blocks.${block.id}`)}
                {kinds.size === 1 && kinds.has(block.id) && <Check className="ml-auto" />}
              </MenuItem>
            ))}
          </MenuSub>
        )}
        <MenuItem onSelect={() => duplicateChosen(editor)}>
          <Copy />
          {t('postEdit.blockMenu.duplicate')}
          <kbd className="menu-key">{isApple ? '⌘D' : 'Ctrl+D'}</kbd>
        </MenuItem>
        <MenuSeparator />
        <MenuItem danger onSelect={() => deleteChosen(editor)}>
          <Trash2 />
          {t('postEdit.blockMenu.delete')}
          <kbd className="menu-key">Del</kbd>
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}
