import { cn } from 'cn'
import { DropdownMenu } from 'radix-ui'
import type { ComponentProps } from 'react'

export const Menu = DropdownMenu.Root
export const MenuTrigger = DropdownMenu.Trigger

export function MenuContent({
  className,
  container,
  ...props
}: ComponentProps<typeof DropdownMenu.Content> & { container?: HTMLElement | null }) {
  return (
    <DropdownMenu.Portal container={container}>
      <DropdownMenu.Content
        sideOffset={4}
        collisionPadding={8}
        className={cn(
          'z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-50 overflow-y-auto rounded-[10px] border bg-popover p-1 text-popover-foreground shadow-(--shadow-float) outline-none',
          className,
        )}
        {...props}
      />
    </DropdownMenu.Portal>
  )
}

export function MenuSeparator() {
  return <DropdownMenu.Separator className="-mx-1 my-1 h-px bg-border" />
}

export function MenuItem({
  className,
  danger = false,
  ...props
}: ComponentProps<typeof DropdownMenu.Item> & { danger?: boolean }) {
  return (
    <DropdownMenu.Item
      className={cn(
        'flex h-9 cursor-pointer items-center gap-3 rounded-md px-3 whitespace-nowrap outline-none select-none data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-muted max-[959px]:h-11 [&_.lucide]:size-[17px]',
        danger ? 'text-destructive' : '[&_.lucide]:text-muted-foreground',
        className,
      )}
      {...props}
    />
  )
}
