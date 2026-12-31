import { useTranslation } from 'react-i18next'
import type { PostState } from '@/shared/api'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Button } from '@/shared/ui/button'

export function DeletePost({
  open,
  state,
  uploading,
  deleting,
  problem,
  close,
  confirm,
}: {
  open: boolean
  state: PostState
  uploading: boolean
  deleting: boolean
  problem: string | null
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
  const trouble = isPublic ? null : uploading ? t('postEdit.delete.uploading') : problem
  return (
    <AlertDialog open={open} onOpenChange={(open) => !open && !deleting && close()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {isPublic ? t('postEdit.delete.publicDescription') : t('postEdit.delete.description')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {trouble && !deleting && (
          <p role="alert" className="text-destructive">
            {trouble}
          </p>
        )}
        <AlertDialogFooter>
          {isPublic ? (
            <AlertDialogCancel>{t('postEdit.delete.close')}</AlertDialogCancel>
          ) : (
            <>
              <AlertDialogCancel disabled={deleting}>{t('postEdit.delete.cancel')}</AlertDialogCancel>
              <Button variant="destructive" disabled={uploading || deleting} onClick={confirm}>
                {deleting ? t('postEdit.delete.deleting') : t('postEdit.delete.confirm')}
              </Button>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
