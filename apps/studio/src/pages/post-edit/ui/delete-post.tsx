import { useTranslation } from 'react-i18next'
import type { PostState } from '@/shared/api'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'

export function DeletePost({
  open,
  state,
  close,
  confirm,
}: {
  open: boolean
  state: PostState
  close: () => void
  confirm: () => void
}) {
  const { t } = useTranslation()
  const isPublic = state === 'public'
  const title = isPublic
    ? t('postEdit.delete.publicTitle')
    : state === 'private'
      ? t('postEdit.delete.privateTitle')
      : t('postEdit.delete.title')
  return (
    <AlertDialog open={open} onOpenChange={(open) => !open && close()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {isPublic ? t('postEdit.delete.publicDescription') : t('postEdit.delete.description')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          {isPublic ? (
            <AlertDialogCancel>{t('postEdit.delete.close')}</AlertDialogCancel>
          ) : (
            <>
              <AlertDialogCancel>{t('postEdit.delete.cancel')}</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={confirm}>
                {t('postEdit.delete.confirm')}
              </AlertDialogAction>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
