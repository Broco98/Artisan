import { useQuery } from '@tanstack/react-query'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { meQuery } from '@/entities/owner'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { LogInForm } from './log-in-form'

export function LogInAgainDialog({ open }: { open: boolean }) {
  const { t } = useTranslation()
  const focusedBefore = useRef<Element | null>(null)
  return (
    <AlertDialog open={open}>
      <AlertDialogContent
        tabIndex={-1}
        className="gap-5 p-6 data-[size=default]:max-w-sm"
        onOpenAutoFocus={(event) => {
          focusedBefore.current = document.activeElement
          event.preventDefault()
          if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (focusedBefore.current instanceof HTMLElement) focusedBefore.current.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="text-xl font-bold tracking-tight">{t('login.againTitle')}</AlertDialogTitle>
          <AlertDialogDescription className="break-keep">{t('login.againHelp')}</AlertDialogDescription>
        </AlertDialogHeader>
        <LogInForm />
        <NoticeLoginInAnotherTab />
      </AlertDialogContent>
    </AlertDialog>
  )
}

function NoticeLoginInAnotherTab() {
  useQuery({ ...meQuery, refetchOnWindowFocus: 'always' })
  return null
}
