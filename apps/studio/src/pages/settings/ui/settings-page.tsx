import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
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
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-8 p-6 md:py-10">
      <header className="flex flex-col gap-2">
        <Link to="/" className="flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          {t('settings.back')}
        </Link>
        <h1 className="text-[27px] font-extrabold tracking-tight min-[1051px]:text-[34px]">{t('settings.title')}</h1>
      </header>

      <ChangePassword />

      <section className="flex flex-col gap-4 border-t border-[#e7ebea] pt-7">
        <h2 className="text-lg font-bold tracking-tight">{t('settings.devices')}</h2>
        <p className="text-sm break-keep text-muted-foreground">{t('settings.devicesHelp')}</p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" size="xl" className="self-start" disabled={logout.isPending}>
              {t('settings.logOutEverywhere')}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('settings.confirmTitle')}</AlertDialogTitle>
              <AlertDialogDescription className="break-keep">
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
          <p role="alert" className="text-sm break-keep text-destructive">
            {message}
          </p>
        )}
      </section>
    </main>
  )
}
