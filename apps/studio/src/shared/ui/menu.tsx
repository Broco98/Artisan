import { cn } from 'cn'
import { Check, ChevronRight } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useId, type ComponentProps, type ReactNode } from 'react'

export const Menu = DropdownMenu.Root
export const MenuTrigger = DropdownMenu.Trigger

const SURFACE =
  'z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-50 overflow-y-auto rounded-[10px] border bg-popover p-1 text-popover-foreground shadow-(--shadow-float) outline-none'

const ITEM =
  'flex h-9 cursor-pointer items-center gap-3 rounded-md px-3 whitespace-nowrap outline-none select-none data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-muted max-[959px]:h-11 [&_.lucide]:size-[17px]'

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
          SURFACE,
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

export function MenuSub({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  return (
    <DropdownMenu.Sub>
      <DropdownMenu.SubTrigger className={cn(ITEM, 'data-[state=open]:bg-muted [&_.lucide]:text-muted-foreground')}>
        {trigger}
        <ChevronRight className="ml-auto" />
      </DropdownMenu.SubTrigger>
      <DropdownMenu.Portal>
        <DropdownMenu.SubContent sideOffset={6} collisionPadding={8} className={SURFACE}>
          {children}
        </DropdownMenu.SubContent>
      </DropdownMenu.Portal>
    </DropdownMenu.Sub>
  )
}

export function MenuGroup({ heading, children }: { heading: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <DropdownMenu.Group aria-labelledby={headingId} className="not-first:mt-1 not-first:border-t not-first:pt-1">
      <DropdownMenu.Label id={headingId} className="px-3 py-2 text-xs font-medium text-muted-foreground">
        {heading}
      </DropdownMenu.Label>
      {children}
    </DropdownMenu.Group>
  )
}

export function MenuRadios<Value extends string>({
  chosen,
  choose,
  choices,
}: {
  chosen: Value
  choose: (value: Value) => void
  choices: { value: Value; name: string; count: number; icon?: ReactNode }[]
}) {
  return (
    <DropdownMenu.RadioGroup value={chosen}>
      {choices.map(({ value, name, count, icon }) => (
        <DropdownMenu.RadioItem key={value} value={value} className={ITEM} onSelect={() => choose(value)}>
          <span className="size-4">{icon}</span>
          {name}
          <span className="count">{count}</span>
          <span className="ml-auto grid size-[17px] place-items-center">
            <DropdownMenu.ItemIndicator>
              <Check />
            </DropdownMenu.ItemIndicator>
          </span>
        </DropdownMenu.RadioItem>
      ))}
    </DropdownMenu.RadioGroup>
  )
}

export function MenuItem({
  className,
  danger = false,
  ...props
}: ComponentProps<typeof DropdownMenu.Item> & { danger?: boolean }) {
  return (
    <DropdownMenu.Item
      className={cn(
        ITEM,
        danger ? 'text-destructive' : '[&_.lucide]:text-muted-foreground',
        className,
      )}
      {...props}
    />
  )
}
