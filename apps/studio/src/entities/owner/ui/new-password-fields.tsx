import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PasswordField } from '@/shared/ui/password-field'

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
  return (
    <>
      <PasswordField
        label={t('newPassword.password')}
        help={t('newPassword.help', { count: MIN_PASSWORD_CHARACTERS })}
        autoComplete="new-password"
        autoFocus={autoFocus}
        value={fields.password}
        onChange={fields.setPassword}
        invalid={fields.problem === 'tooShort'}
      />
      <PasswordField
        label={t('newPassword.again')}
        autoComplete="new-password"
        value={fields.again}
        onChange={fields.setAgain}
        invalid={fields.problem === 'mismatch'}
      />
      {fields.problem && (
        <p role="alert" className="text-sm break-keep text-destructive">
          {t(`newPassword.${fields.problem}`, { count: MIN_PASSWORD_CHARACTERS })}
        </p>
      )}
    </>
  )
}
