import type { Editor } from '@tiptap/core'
import { useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/shared/ui/menu'
import { BLOCKS, addBlock } from './blocks'

export function BlockMenu({
  editor,
  label,
  className,
  position,
  onOpenChange,
  children,
}: {
  editor: Editor
  label: string
  className: string
  position: () => number
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const place = useRef(0)
  return (
    <Menu
      onOpenChange={(open) => {
        if (open) place.current = position()
        onOpenChange?.(open)
      }}
    >
      <MenuTrigger className={className} aria-label={label} title={label}>
        {children}
      </MenuTrigger>
      <MenuContent
        align="start"
        aria-label={t('postEdit.slash.label')}
        className="grid w-80 max-w-[calc(100vw-16px)] grid-cols-2"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          editor.view.focus()
        }}
      >
        {BLOCKS.map((block) => (
          <MenuItem key={block.id} onSelect={() => addBlock(editor, block, place.current)}>
            <block.icon />
            {t(`postEdit.blocks.${block.id}`)}
            {block.typed && (
              <kbd className="typed" aria-hidden="true">
                {block.typed}
              </kbd>
            )}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  )
}
