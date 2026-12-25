import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

const MIN_PASSWORD_CHARACTERS = 15

function isTooShort(password: string): boolean {
  return [...password.normalize('NFC')].length < MIN_PASSWORD_CHARACTERS
}

type Problem = 'tooShort' | 'mismatch'

export function useNewPassword() {
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [problem, setProblem] = useState<Problem | null>(null)

  function confirmed(): string | null {
    const found = isTooShort(password) ? 'tooShort' : password !== again ? 'mismatch' : null
    setProblem(found)
    return found === null ? password : null
  }

  function clear() {
    setPassword('')
    setAgain('')
    setProblem(null)
  }

  return { password, setPassword, again, setAgain, problem, confirmed, clear }
}

export function NewPasswordFields({
  fields,
  autoFocus = false,
}: {
  fields: ReturnType<typeof useNewPassword>
  autoFocus?: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-new`}>{t('newPassword.password')}</Label>
        <Input
          id={`${id}-new`}
          type="password"
          autoComplete="new-password"
          autoFocus={autoFocus}
          required
          value={fields.password}
          onChange={(event) => fields.setPassword(event.target.value)}
          aria-invalid={fields.problem === 'tooShort'}
          aria-describedby={`${id}-help`}
        />
        <p id={`${id}-help`} className="text-sm break-keep text-muted-foreground">
          {t('newPassword.help', { count: MIN_PASSWORD_CHARACTERS })}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-again`}>{t('newPassword.again')}</Label>
        <Input
          id={`${id}-again`}
          type="password"
          autoComplete="new-password"
          required
          value={fields.again}
          onChange={(event) => fields.setAgain(event.target.value)}
          aria-invalid={fields.problem === 'mismatch'}
        />
      </div>
      {fields.problem && (
        <p role="alert" className="text-sm break-keep text-destructive">
          {t(`newPassword.${fields.problem}`, { count: MIN_PASSWORD_CHARACTERS })}
        </p>
      )}
    </>
  )
}
