import type { Editor } from '@tiptap/core'
import { useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Menu, MenuContent, MenuGroup, MenuItem, MenuTrigger } from '@/shared/ui/menu'
import '@/shared/ui/scroller.css'
import { BLOCKS, addBlock, grouped } from './blocks'
import { TypedKey } from './typed-key'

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
        className="block-choices flex flex-col overflow-hidden p-0"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          editor.view.focus()
        }}
      >
        <div className="scroller">
          {grouped(BLOCKS).map((group) => (
            <MenuGroup key={group.id} heading={t(`postEdit.blockGroups.${group.id}`)}>
              {group.blocks.map((block) => (
                <MenuItem key={block.id} onSelect={() => addBlock(editor, block, place.current)}>
                  <block.icon />
                  {t(`postEdit.blocks.${block.id}`)}
                  <TypedKey typed={block.typed} />
                </MenuItem>
              ))}
            </MenuGroup>
          ))}
        </div>
      </MenuContent>
    </Menu>
  )
}
