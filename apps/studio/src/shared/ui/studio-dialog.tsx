import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { rememberFocus } from '@/shared/lib/remember-focus'
import { Dialog, DialogCloseButton, DialogContent, DialogOverlay, DialogPortal, DialogTitle } from './dialog'
import './window.css'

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
            ;(startAt?.current ?? ref.current)?.focus()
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
