import { useEffect, useRef, useState, type FocusEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/button'
import { useNotice } from '@/shared/ui/notice'
import { cleanName } from '../model/tree'

const LONGEST_NAME = 40

function afterPress(act: () => void) {
  if (!document.querySelector(':active')) return act()
  const listening = new AbortController()
  const release = () => {
    listening.abort()
    setTimeout(act)
  }
  window.addEventListener('pointerup', release, { signal: listening.signal })
  window.addEventListener('pointercancel', release, { signal: listening.signal })
}

export function NameForm({
  initial = '',
  label,
  className,
  field,
  buttons = false,
  problemWith,
  save,
  close,
}: {
  initial?: string
  label: string
  className: string
  field?: RefObject<HTMLInputElement | null>
  buttons?: boolean
  problemWith: (name: string) => string | null
  save: (name: string) => void
  close: (returnFocus: boolean) => void
}) {
  const { t } = useTranslation()
  const say = useNotice()
  const own = useRef<HTMLInputElement>(null)
  const input = field ?? own
  const settled = useRef(false)
  const [problem, setProblem] = useState<string | null>(null)
  useEffect(() => {
    settled.current = false
    input.current?.focus({ preventScroll: true })
    input.current?.select()
    input.current?.closest('form')?.scrollIntoView({ block: 'nearest' })
  }, [input])

  function leave(returnFocus: boolean) {
    settled.current = true
    close(returnFocus)
  }

  function submit() {
    const name = cleanName(input.current?.value ?? '')
    if (!name || name === initial) return leave(true)
    const wrong = problemWith(name)
    setProblem(wrong)
    if (wrong) return
    if (initial) leave(true)
    save(name)
    if (!initial && input.current) input.current.value = ''
  }

  function leftField(event: FocusEvent<HTMLFormElement>) {
    if (settled.current || !document.hasFocus() || event.currentTarget.contains(event.relatedTarget)) return
    const name = cleanName(input.current?.value ?? '')
    settled.current = true
    afterPress(() => {
      const wrong = name && name !== initial ? problemWith(name) : null
      if (wrong) say(t('categories.notSaved', { name, why: wrong }))
      else if (name && name !== initial) save(name)
      close(false)
    })
  }

  return (
    <form
      className={className}
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
      onBlur={leftField}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
        event.preventDefault()
        leave(true)
      }}
    >
      <input
        ref={input}
        name="name"
        defaultValue={initial}
        maxLength={LONGEST_NAME}
        autoComplete="off"
        aria-label={label}
        aria-invalid={problem !== null || undefined}
        placeholder={label}
      />
      {buttons && (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => leave(true)}
          >
            {t('common.cancel')}
          </Button>
          <Button variant="secondary" size="sm" onMouseDown={(event) => event.preventDefault()}>
            {t('categories.save')}
          </Button>
        </>
      )}
      {problem && <p role="alert">{problem}</p>}
    </form>
  )
}
