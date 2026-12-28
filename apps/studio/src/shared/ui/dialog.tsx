import { XIcon } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useTranslation } from 'react-i18next'

export const Dialog = DialogPrimitive.Root
export const DialogContent = DialogPrimitive.Content
export const DialogPortal = DialogPrimitive.Portal
export const DialogTitle = DialogPrimitive.Title

export function DialogOverlay() {
  return <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-(--dialog-veil) data-open:animate-in data-open:fade-in-0" />
}

export function DialogCloseButton() {
  const { t } = useTranslation()
  return (
    <DialogPrimitive.Close className="round" aria-label={t('common.close')}>
      <XIcon />
    </DialogPrimitive.Close>
  )
}
