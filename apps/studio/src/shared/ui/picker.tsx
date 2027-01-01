import { cn } from 'cn'
import { Check, ChevronDown, Plus, Search } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '../lib/error-message'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from './command'
import './picker.css'

const OPTIONS_WITHOUT_SEARCH = 8

export interface PickerOption {
  value: string
  name: string
  above?: string
  disabled?: boolean
}

export interface PickerCreation {
  label: string
  nameLabel: string
  searchLabel: string
  saveLabel: string
  labelOf: (name: string) => string
  problemWith: (name: string) => string | null
  save: (name: string) => Promise<void>
}

const LONGEST_NAME = 40

export function Picker({
  label,
  value,
  options,
  onChange,
  disabled = false,
  className = 'picker',
  title,
  creation,
  children,
}: {
  label: string
  value: string
  options: PickerOption[]
  onChange: (value: string) => void
  disabled?: boolean
  className?: string
  title?: string
  creation?: PickerCreation
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [naming, setNaming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const listId = useId()
  const command = useRef<HTMLDivElement>(null)
  const chosen = options.find((option) => option.value === value)
  const searchable = creation !== undefined || options.length > OPTIONS_WITHOUT_SEARCH
  const newName = typed.trim().replace(/\s+/g, ' ')
  const taken = options.some(({ above, name }) => !above && name === newName)

  function show(next: boolean) {
    setOpen(next)
    setTyped('')
    setNaming(false)
    setProblem(null)
  }

  async function create({ problemWith, save }: PickerCreation) {
    if (!newName) {
      setNaming(true)
      command.current?.querySelector('input')?.focus()
      return
    }
    if (saving) return
    const wrong = problemWith(newName)
    setProblem(wrong)
    if (wrong) return
    setSaving(true)
    try {
      await save(newName)
      show(false)
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={show} modal>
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
            label={naming ? creation?.nameLabel : label}
            defaultValue={value === '' ? EMPTY : value}
            filter={(_, typed, names) => Number(names?.some((name) => includes(name, typed)) ?? false)}
            className="picker-list"
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing || !creation || !newName) return
              if (event.target instanceof HTMLButtonElement || command.current?.querySelector('[role="option"]')) return
              event.preventDefault()
              void create(creation)
            }}
          >
            {searchable && (
              <div className="picker-search">
                {naming ? <Plus /> : <Search />}
                <CommandInput
                  value={typed}
                  onValueChange={(next) => {
                    setTyped(next)
                    setProblem(null)
                  }}
                  maxLength={LONGEST_NAME}
                  placeholder={naming ? creation?.nameLabel : (creation?.searchLabel ?? t('common.search'))}
                />
              </div>
            )}
            <CommandList id={listId} label={label} className={cn(naming && 'hidden')}>
              {!creation && <CommandEmpty className="picker-empty">{t('common.nothingFound')}</CommandEmpty>}
              {(naming ? [] : options).map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.value === '' ? EMPTY : option.value}
                  keywords={[(option.above ?? '') + option.name]}
                  disabled={option.disabled}
                  aria-checked={option.value === value}
                  className={cn(option.disabled && 'cursor-default opacity-50')}
                  onSelect={() => {
                    show(false)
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
            {creation && (naming || !taken) && (
              <button
                type="button"
                className="picker-new"
                disabled={saving || (naming && !newName)}
                onClick={() => void create(creation)}
              >
                <Plus />
                <span className="name">{newName ? creation.labelOf(newName) : naming ? creation.saveLabel : creation.label}</span>
              </button>
            )}
            {problem && (
              <p role="alert" className="picker-problem">
                {problem}
              </p>
            )}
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
