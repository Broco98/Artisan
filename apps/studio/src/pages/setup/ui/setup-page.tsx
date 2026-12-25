import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NewPasswordFields, passwordSetupQuery, registerPassword, resumeSession, useNewPassword } from '@/entities/owner'
import { ApiError } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { Button } from '@/shared/ui/button'

export function SetupPage() {
  const { t } = useTranslation()
  const code = useLocation({ select: ({ hash }) => new URLSearchParams(hash).get('code') ?? '' })
  const setup = useQuery(passwordSetupQuery(code))

  if (setup.isPending) return null
  if (setup.isError) {
    return (
      <Page title={t('setup.title')}>
        <p role="alert" className="text-sm break-keep text-destructive">
          {errorMessage(setup.error)}
        </p>
        <Button variant="outline" onClick={() => void setup.refetch()}>
          {t('common.reload')}
        </Button>
      </Page>
    )
  }

  const { registered, link } = setup.data
  if (link === 'usable') return <RegisterPassword key={code} code={code} registered={registered} />
  return (
    <Page title={link === 'unusable' ? t('setup.unusableTitle') : t(registered ? 'setup.doneTitle' : 'setup.title')}>
      {link === 'unusable' && <p className="text-sm break-keep">{t('setup.unusableHelp')}</p>}
      {registered ? <LoginInstead /> : <FindLink />}
    </Page>
  )
}

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </main>
  )
}

function Command({ children }: { children: string }) {
  return <code className="block overflow-x-auto rounded-md bg-muted p-2 text-sm">{children}</code>
}

function FindLink() {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm break-keep text-muted-foreground">{t('setup.findLink')}</p>
      <Command>{t('setup.logsCommand')}</Command>
      <p className="text-sm break-keep text-muted-foreground">{t('setup.expiredLink')}</p>
      <Command>{t('setup.restartCommand')}</Command>
    </div>
  )
}

function LoginInstead() {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm break-keep text-muted-foreground">{t('setup.done')}</p>
      <Button size="lg" asChild>
        <Link to="/login">{t('login.submit')}</Link>
      </Button>
    </div>
  )
}

function RegisterPassword({ code, registered }: { code: string; registered: boolean }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const fields = useNewPassword()

  const register = useMutation({
    mutationFn: registerPassword,
    onSuccess: async (me) => {
      resumeSession(queryClient, me)
      await navigate({ to: '/posts', replace: true })
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.code === 'setup_link_invalid') {
        await queryClient.invalidateQueries({ queryKey: passwordSetupQuery(code).queryKey })
      }
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const password = fields.confirmed()
    if (password !== null) register.mutate({ code, password })
  }

  return (
    <Page title={t(registered ? 'setup.resetTitle' : 'setup.title')}>
      <p className="text-sm break-keep text-muted-foreground">{t(registered ? 'setup.resetHelp' : 'setup.help')}</p>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <NewPasswordFields fields={fields} autoFocus />
        {register.error && (
          <p role="alert" className="text-sm break-keep text-destructive">
            {errorMessage(register.error)}
          </p>
        )}
        <Button type="submit" size="lg" disabled={register.isPending}>
          {t(register.isPending ? 'setup.submitting' : registered ? 'setup.resetSubmit' : 'setup.submit')}
        </Button>
      </form>
    </Page>
  )
}
