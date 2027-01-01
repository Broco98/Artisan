import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { rememberFocus } from '@/shared/lib/remember-focus'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './alert-dialog'

export interface Question {
  title: string
  lines: string[]
  yes?: string
  danger?: boolean
  done?: () => void
}

export function AskDialog({ question, close }: { question: Question | null; close: () => void }) {
  return question && <OpenDialog question={question} close={close} />
}

function OpenDialog({ question, close }: { question: Question; close: () => void }) {
  const { t } = useTranslation()
  const [restoreFocus] = useState(rememberFocus)
  const { title, lines, yes, danger = false, done } = question
  return (
    <AlertDialog open onOpenChange={(open) => !open && close()}>
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          restoreFocus?.()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="grid gap-1">
              {lines.map((line, at) => (
                <p key={at}>{line}</p>
              ))}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel variant={yes ? 'ghost' : 'secondary'}>{yes ? t('common.cancel') : t('common.understood')}</AlertDialogCancel>
          {yes && (
            <AlertDialogAction variant={danger ? 'destructive' : 'default'} onClick={done}>
              {yes}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
