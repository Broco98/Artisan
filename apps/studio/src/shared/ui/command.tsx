import { Command as CommandPrimitive } from 'cmdk'
import { cn } from 'cn'
import type { ComponentProps } from 'react'
import './scroller.css'

export function Command({ className, ...props }: ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      className={cn(
        'flex flex-col overflow-hidden rounded-[10px] border bg-popover text-popover-foreground shadow-(--shadow-float) outline-none',
        className,
      )}
      {...props}
    />
  )
}

export const CommandInput = CommandPrimitive.Input
export const CommandEmpty = CommandPrimitive.Empty

export function CommandList({ className, ...props }: ComponentProps<typeof CommandPrimitive.List>) {
  return <CommandPrimitive.List className={cn('scroller min-h-0 outline-none', className)} {...props} />
}

export function CommandItem({ className, ...props }: ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      className={cn(
        'flex h-9 cursor-pointer items-center gap-3 rounded-md px-3 select-none data-selected:bg-muted max-[959px]:h-11 [&_.lucide]:size-[17px] [&_.lucide]:text-muted-foreground',
        className,
      )}
      {...props}
    />
  )
}
