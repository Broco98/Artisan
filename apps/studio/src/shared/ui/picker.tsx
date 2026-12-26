import { cn } from 'cn'
import { Check, ChevronDown, Search } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from './command'
import './picker.css'

const OPTIONS_WITHOUT_SEARCH = 8

export interface PickerOption {
  value: string
  name: string
  above?: string
  disabled?: boolean
}

export function Picker({
  label,
  value,
  options,
  onChange,
  disabled = false,
  className = 'picker',
  title,
  children,
}: {
  label: string
  value: string
  options: PickerOption[]
  onChange: (value: string) => void
  disabled?: boolean
  className?: string
  title?: string
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const listId = useId()
  const command = useRef<HTMLDivElement>(null)
  const chosen = options.find((option) => option.value === value)
  const searchable = options.length > OPTIONS_WITHOUT_SEARCH
  return (
    <Popover.Root open={open} onOpenChange={setOpen} modal>
      <Popover.Trigger
        type="button"
        role="combobox"
        aria-label={label}
        aria-controls={open ? listId : undefined}
        aria-haspopup="listbox"
        className={className}
        disabled={disabled}
        title={title}
      >
        {children ?? <span className="name">{chosen && <OptionName {...chosen} />}</span>}
        <ChevronDown />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          collisionPadding={8}
          aria-label={label}
          className="z-60 outline-none"
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            const typing = searchable && window.matchMedia('(hover: hover)').matches
            const target = typing ? command.current?.querySelector('input') : command.current
            target?.focus({ preventScroll: true })
            requestAnimationFrame(() => {
              command.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'center' })
            })
          }}
        >
          <Command
            ref={command}
            label={label}
            defaultValue={value === '' ? EMPTY : value}
            filter={(_, typed, names) => Number(names?.some((name) => includes(name, typed)) ?? false)}
            className="picker-list"
          >
            {searchable && (
              <div className="picker-search">
                <Search />
                <CommandInput placeholder={t('common.search')} />
              </div>
            )}
            <CommandList id={listId} label={label}>
              <CommandEmpty className="picker-empty">{t('common.nothingFound')}</CommandEmpty>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.value === '' ? EMPTY : option.value}
                  keywords={[(option.above ?? '') + option.name]}
                  disabled={option.disabled}
                  aria-checked={option.value === value}
                  className={cn(option.disabled && 'cursor-default opacity-50')}
                  onSelect={() => {
                    setOpen(false)
                    if (option.value !== value) onChange(option.value)
                  }}
                >
                  <span className="name flex-1">
                    <OptionName {...option} />
                  </span>
                  {option.value === value && <Check />}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

const EMPTY = 'none'

function OptionName({ above, name }: PickerOption) {
  return (
    <>
      {above && <span className="text-muted-foreground">{above}</span>}
      {name}
    </>
  )
}

function includes(name: string, typed: string): boolean {
  const plain = (text: string) => text.replace(/\s+/g, '').toLowerCase()
  return plain(name).includes(plain(typed))
}
