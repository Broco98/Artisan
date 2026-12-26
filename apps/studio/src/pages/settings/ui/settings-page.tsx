import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { logOutEverywhere } from '@/entities/owner'
import { errorMessage } from '@/shared/lib/error-message'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/ui/alert-dialog'
import { Button } from '@/shared/ui/button'
import { TopBar } from '@/shared/ui/top-bar'
import { ChangePassword } from './change-password'

export function SettingsPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const logout = useMutation({
    mutationFn: logOutEverywhere,
    onSuccess: async () => {
      await navigate({ to: '/login' })
      queryClient.clear()
    },
  })

  const message = logout.error ? errorMessage(logout.error) : null

  return (
    <>
      <TopBar>
        <span className="bar-name">{t('app.name')}</span>
      </TopBar>
      <main className="page flex flex-col gap-6">
        <h1 className="text-[26px] leading-snug font-[680] tracking-[-0.035em]">{t('settings.title')}</h1>

        <ChangePassword />

        <section className="flex flex-col gap-4 border-t pt-6">
          <h2 className="text-xl font-[650] tracking-[-0.025em]">{t('settings.devices')}</h2>
          <p className="text-muted-foreground">{t('settings.devicesHelp')}</p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="xl" className="self-start" disabled={logout.isPending}>
                {t('settings.logOutEverywhere')}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('settings.confirmTitle')}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t('settings.confirmBody')}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('settings.cancel')}</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => logout.mutate()}>
                  {t('settings.confirm')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          {message && (
            <p role="alert" className="text-destructive">
              {message}
            </p>
          )}
        </section>
      </main>
    </>
  )
}
