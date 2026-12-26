import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LogInForm } from '@/features/log-in'
import { EntryPage } from '@/shared/ui/entry-page'

export function LoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()

  return (
    <EntryPage title={t('login.title')}>
      <LogInForm autoFocus onLoggedIn={() => navigate({ to: '/' })} />
    </EntryPage>
  )
}
