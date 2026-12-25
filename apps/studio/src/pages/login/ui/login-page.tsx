import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LogInForm } from '@/features/log-in'

export function LoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">{t('login.title')}</h1>
      <LogInForm autoFocus onLoggedIn={() => navigate({ to: '/' })} />
    </main>
  )
}
