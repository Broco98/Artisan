import { Command as CommandPrimitive } from 'cmdk'
import { cn } from 'cn'
import type { ComponentProps } from 'react'

export function Command({ className, ...props }: ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      className={cn(
        'flex flex-col overflow-hidden rounded-[10px] border bg-popover p-1 text-popover-foreground shadow-(--shadow-float)',
        className,
      )}
      {...props}
    />
  )
}

export function CommandList({ className, ...props }: ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List className={cn('max-h-80 scroll-py-1 overflow-y-auto outline-none', className)} {...props} />
  )
}

export function CommandItem({ className, ...props }: ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      className={cn(
        'flex h-9 cursor-default items-center gap-3 rounded-md px-3 select-none data-selected:bg-muted max-[959px]:h-11 [&_.lucide]:size-[17px] [&_.lucide]:text-muted-foreground',
        className,
      )}
      {...props}
    />
  )
}
