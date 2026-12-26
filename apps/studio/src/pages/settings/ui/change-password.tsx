import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { NewPasswordFields, changePassword, useNewPassword } from '@/entities/owner'
import { errorMessage } from '@/shared/lib/error-message'
import { Button } from '@/shared/ui/button'
import { PasswordField } from '@/shared/ui/password-field'

export function ChangePassword() {
  const { t } = useTranslation()
  const [current, setCurrent] = useState('')
  const fields = useNewPassword()

  const change = useMutation({
    mutationFn: changePassword,
    onSuccess: () => {
      setCurrent('')
      fields.clear()
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    change.reset()
    const password = fields.confirmed()
    if (password !== null) change.mutate({ current_password: current, new_password: password })
  }

  return (
    <section className="flex flex-col gap-4 border-t pt-6">
      <h2 className="text-xl font-[650] tracking-[-0.025em]">{t('settings.password.title')}</h2>
      <p className="text-muted-foreground">{t('settings.password.help')}</p>
      <form className="flex max-w-md flex-col gap-4" onSubmit={submit}>
        <PasswordField
          label={t('settings.password.current')}
          autoComplete="current-password"
          value={current}
          onChange={setCurrent}
        />
        <NewPasswordFields fields={fields} />
        {change.error && (
          <p role="alert" className="text-[13px] text-destructive">
            {errorMessage(change.error)}
          </p>
        )}
        {change.isSuccess && (
          <p role="status">
            {t('settings.password.changed')}
          </p>
        )}
        <Button type="submit" className="self-start" disabled={change.isPending}>
          {t(change.isPending ? 'settings.password.submitting' : 'settings.password.submit')}
        </Button>
      </form>
    </section>
  )
}
