import { useMutation } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { NewPasswordFields, changePassword, useNewPassword } from '@/entities/owner'
import { errorMessage } from '@/shared/lib/error-message'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

export function ChangePassword() {
  const { t } = useTranslation()
  const id = useId()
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
    <section className="flex flex-col gap-3">
      <h2 className="font-medium">{t('settings.password.title')}</h2>
      <p className="text-sm break-keep text-muted-foreground">{t('settings.password.help')}</p>
      <form className="flex max-w-sm flex-col gap-4" onSubmit={submit}>
        <div className="flex flex-col gap-2">
          <Label htmlFor={id}>{t('settings.password.current')}</Label>
          <Input
            id={id}
            type="password"
            autoComplete="current-password"
            required
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
        </div>
        <NewPasswordFields fields={fields} />
        {change.error && (
          <p role="alert" className="text-sm break-keep text-destructive">
            {errorMessage(change.error)}
          </p>
        )}
        {change.isSuccess && (
          <p role="status" className="text-sm break-keep">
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
