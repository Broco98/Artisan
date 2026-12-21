import type { ReactNode } from 'react'
import { Dialog, DialogContent, DialogTitle } from './dialog'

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
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent aria-describedby={undefined} className={'studio dialog ' + (wide ? 'readerDialog' : '')}>
        <DialogTitle>{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  )
}
