import { Popover } from 'radix-ui'
import { useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { AccessSign, type Access } from '@/entities/post'
import { Button } from '@/shared/ui/button'
import type { usePostEditing } from '../model/use-post-editing'
import { useSpoken } from '../model/use-spoken'

const DOUBLE_PRESS_MS = 500

export function StatusSentence({
  editing,
  access,
  address,
  copy,
  open,
  setOpen,
}: {
  editing: ReturnType<typeof usePostEditing>
  access: Access
  address: string | null
  copy: () => Promise<void>
  open: boolean
  setOpen: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const { autosave, blank, trouble, working, unpublish, unpublishProblem } = editing
  const meaningId = useId()
  const content = useRef<HTMLDivElement>(null)
  const settledPrivate = access === 'private' && !unpublish.isPending
  useEffect(() => {
    if (settledPrivate) content.current?.focus()
  }, [settledPrivate])

  const seen = t(access === 'private' ? 'posts.access.private' : 'posts.access.public')
  const readersSee = access === 'private' ? null : t(`postEdit.readersSee.${access}`)
  const rest = trouble ?? working ?? readersSee ?? (blank ? null : t('postEdit.save.saved'))
  const spoken = useSpoken({
    state: readersSee ? `${seen} · ${readersSee}` : seen,
    trouble,
    savedCount: autosave.savedCount,
  })

  return (
    <>
      <Popover.Root
        modal
        open={open}
        onOpenChange={(next) => {
          if (!unpublish.isPending) setOpen(next)
        }}
      >
        <Popover.Trigger className="sentence">
          <AccessSign access={access} />
          <span className="name">
            <b>{seen}</b>
            {rest && (
              <>
                {' · '}
                <span className={trouble ? 'trouble' : undefined}>{rest}</span>
              </>
            )}
          </span>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            ref={content}
            sideOffset={4}
            collisionPadding={8}
            aria-label={t('postEdit.access')}
            aria-describedby={meaningId}
            className="sentence-window"
            onInteractOutside={(event) => {
              if (Date.now() - unpublish.submittedAt < DOUBLE_PRESS_MS) event.preventDefault()
            }}
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              content.current?.focus()
            }}
          >
            {unpublish.isSuccess ? (
              <p id={meaningId}>
                <b>{t('postEdit.publish.unpublished')}</b>
                {t('postEdit.publish.unpublishedHelp')}
              </p>
            ) : (
              <p id={meaningId}>{t(`postEdit.meaning.${access}`)}</p>
            )}
            {access !== 'private' && address && (
              <>
                <div className="address">
                  <a className="name" href={address} target="_blank" rel="noopener">
                    {address}
                  </a>
                  <Button variant="ghost" size="sm" onClick={() => void copy()}>
                    {t('postEdit.publish.copy')}
                  </Button>
                </div>
                {unpublishProblem && (
                  <p role="alert" className="trouble">
                    {unpublishProblem}
                  </p>
                )}
                <Button variant="ghost-destructive" size="sm" disabled={unpublish.isPending} onClick={editing.startUnpublish}>
                  {t('postEdit.publish.unpublish')}
                </Button>
              </>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <span role="status" aria-live="polite" className="sr-only">
        {spoken}
      </span>
    </>
  )
}
