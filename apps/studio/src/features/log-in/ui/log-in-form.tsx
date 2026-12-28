import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { logIn, resumeSession } from '@/entities/owner'
import { errorMessage } from '@/shared/lib/error-message'
import { Button } from '@/shared/ui/button'
import { PasswordField } from '@/shared/ui/password-field'

export function LogInForm({
  autoFocus = false,
  onLoggedIn,
}: {
  autoFocus?: boolean
  onLoggedIn?: () => Promise<void>
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [password, setPassword] = useState('')

  const login = useMutation({
    mutationFn: logIn,
    onSuccess: async (me) => {
      resumeSession(queryClient, me)
      await onLoggedIn?.()
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    login.mutate(password)
  }

  const message = login.error ? errorMessage(login.error, { unauthorized: t('login.wrongPassword') }) : null

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <PasswordField
        label={t('login.password')}
        autoComplete="current-password"
        autoFocus={autoFocus}
        value={password}
        onChange={setPassword}
        invalid={message !== null}
      />
      {message && (
        <p role="alert" className="text-[13px] text-destructive">
          {message}
        </p>
      )}
      <Button type="submit" size="xl" disabled={login.isPending}>
        {login.isPending ? t('login.submitting') : t('login.submit')}
      </Button>
      <details className="text-muted-foreground">
        <summary className="cursor-pointer">{t('login.forgot')}</summary>
        <p className="mt-2">{t('login.forgotHelp')}</p>
        <code className="mt-2 block overflow-x-auto whitespace-pre rounded-[10px] bg-[var(--color-surface)] px-3 py-2.5 font-(family-name:--font-code) text-[13px]">{t('login.forgotCommand')}</code>
      </details>
    </form>
  )
}
