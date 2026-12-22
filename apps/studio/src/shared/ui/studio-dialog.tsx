import { useState, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogTitle } from './dialog'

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
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const [restoreFocus] = useState(rememberFocus)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className={'studio dialog ' + (wide ? 'readerDialog' : '')}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          restoreFocus?.()
        }}
      >
        <DialogTitle>{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  )
}
