import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { Dialog, DialogCloseButton, DialogContent, DialogOverlay, DialogPortal, DialogTitle } from './dialog'
import './window.css'

function rememberFocus() {
  const element = document.activeElement
  if (!(element instanceof HTMLElement) || element === document.body) return
  const input = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element : null
  const start = input?.selectionStart
  const end = input?.selectionEnd
  const direction = input?.selectionDirection
  const selection = element.isContentEditable ? window.getSelection() : null
  const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null
  return () => {
    if (!element.isConnected || document.activeElement !== document.body) return
    element.focus({ preventScroll: true })
    if (input && start != null && end != null) input.setSelectionRange(start, end, direction ?? undefined)
    if (selection && range && element.contains(range.commonAncestorContainer)) {
      selection.removeAllRanges()
      selection.addRange(range)
    }
  }
}

export function StudioDialog({
  title,
  close,
  children,
  className = 'sheet-on-phone',
  head,
  hideHead = false,
  titleRef,
  startAt,
  keepOpenOnEscape,
}: {
  title: string
  close: () => void
  children: ReactNode
  className?: string
  head?: ReactNode
  hideHead?: boolean
  titleRef?: RefObject<HTMLHeadingElement | null>
  startAt?: RefObject<HTMLElement | null>
  keepOpenOnEscape?: (target: Element) => boolean
}) {
  const [restoreFocus] = useState(rememberFocus)
  const heading = useRef<HTMLHeadingElement>(null)
  const ref = titleRef ?? heading
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogPortal>
        <DialogOverlay />
        <DialogContent
          aria-describedby={undefined}
          className={'window ' + className}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            ;(startAt ?? ref).current?.focus()
          }}
          onEscapeKeyDown={(event) => {
            if (event.target instanceof Element && keepOpenOnEscape?.(event.target)) event.preventDefault()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            restoreFocus?.()
          }}
        >
          {hideHead ? (
            <DialogTitle className="sr-only">{title}</DialogTitle>
          ) : (
            <div className="window-head">
              <DialogTitle ref={ref} tabIndex={-1}>
                {title}
              </DialogTitle>
              {head}
              <DialogCloseButton />
            </div>
          )}
          {children}
        </DialogContent>
      </DialogPortal>
    </Dialog>
  )
}
