import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

const MOST_SHORT_TITLE_CHARS = 40

interface TitleBoxProps {
  value: string
  onChange: (value: string) => void
  autoFocus?: boolean
}

export function TitleBox({ value, onChange, autoFocus = false }: TitleBoxProps) {
  const { t } = useTranslation()
  const box = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const title = box.current
    if (!title) return
    let width = 0
    const fitHeight = () => {
      if (title.clientWidth === 0 || title.clientWidth === width) return
      width = title.clientWidth
      title.style.height = 'auto'
      title.style.height = `${title.scrollHeight}px`
    }
    fitHeight()
    const observer = new ResizeObserver(fitHeight)
    observer.observe(title)
    return () => observer.disconnect()
  }, [value])
  return (
    <textarea
      ref={box}
      rows={1}
      autoFocus={autoFocus}
      aria-label={t('postEdit.titleLabel')}
      placeholder={t('postEdit.titlePlaceholder')}
      className={'title ' + ([...value].length > MOST_SHORT_TITLE_CHARS ? 'long' : '')}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        event.preventDefault()
        document.querySelector<HTMLElement>('.artisan-editor .tiptap')?.focus()
      }}
    />
  )
}
