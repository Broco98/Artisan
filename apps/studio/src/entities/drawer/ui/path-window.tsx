import { useMutation } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '@/shared/lib/error-message'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import { pathProblem, type PathProblem } from '../model/path-problem'

const EDGE_SPACES = /^ +| +$/g

export function PathWindow({
  title,
  action,
  initial = '',
  save,
  close,
}: {
  title: string
  action: string
  initial?: string
  save: (path: string) => Promise<void>
  close: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const field = useRef<HTMLInputElement>(null)
  const [path, setPath] = useState(initial)
  const [wrong, setWrong] = useState<PathProblem | null>(null)
  const saving = useMutation({ mutationFn: save })
  const taken = t('memory.path.taken')
  const problem = wrong
    ? t(`memory.path.problems.${wrong}`)
    : saving.isError
      ? errorMessage(saving.error, { validation: taken, version_conflict: taken })
      : null

  function submit() {
    if (path !== '' && path === initial) return close()
    const typed = path.replaceAll(EDGE_SPACES, '')
    const found = pathProblem(typed)
    setWrong(found)
    if (found === null) saving.mutate(typed)
  }

  return (
    <StudioDialog title={title} close={close} startAt={field}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <div className="field">
          <label className="field-name" htmlFor={id}>
            {t('memory.path.label')}
          </label>
          <Input
            ref={field}
            id={id}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={t('memory.path.placeholder')}
            aria-invalid={problem !== null || undefined}
            aria-describedby={`${id}-help`}
            value={path}
            onChange={(event) => {
              setPath(event.target.value)
              setWrong(null)
              saving.reset()
            }}
          />
        </div>
        <p id={`${id}-help`} className="window-note">
          {t('memory.path.help')}
        </p>
        {problem && (
          <p role="alert" className="window-note">
            {problem}
          </p>
        )}
        <div className="window-foot">
          <Button type="button" variant="ghost" onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button disabled={saving.isPending}>{action}</Button>
        </div>
      </form>
    </StudioDialog>
  )
}
