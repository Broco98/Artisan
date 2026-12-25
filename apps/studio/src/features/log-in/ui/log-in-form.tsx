import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { logIn, resumeSession } from '@/entities/owner'
import { errorMessage } from '@/shared/lib/error-message'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

export function LogInForm({
  autoFocus = false,
  onLoggedIn,
}: {
  autoFocus?: boolean
  onLoggedIn?: () => Promise<void>
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const id = useId()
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
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>{t('login.password')}</Label>
        <Input
          id={id}
          type="password"
          autoComplete="current-password"
          autoFocus={autoFocus}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={message !== null}
        />
      </div>
      {message && (
        <p role="alert" className="text-sm break-keep text-destructive">
          {message}
        </p>
      )}
      <Button type="submit" size="lg" disabled={login.isPending}>
        {login.isPending ? t('login.submitting') : t('login.submit')}
      </Button>
      <details className="text-sm text-muted-foreground">
        <summary className="cursor-pointer">{t('login.forgot')}</summary>
        <p className="mt-2 break-keep">{t('login.forgotHelp')}</p>
        <code className="mt-2 block overflow-x-auto rounded-md bg-muted p-2">{t('login.forgotCommand')}</code>
      </details>
    </form>
  )
}
