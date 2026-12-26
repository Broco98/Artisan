import { ImagePlus } from 'lucide-react'
import { useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BlogMark } from '@/entities/owner'
import { imageErrorMessage } from '@/features/image-upload'
import type { BlogSettings } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { AskDialog } from '@/shared/ui/ask-dialog'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import { SITES } from '../model/links'
import { useProfileEdit } from '../model/use-profile-edit'

const MOST = { name: 60, description: 400 }

export function ProfileWindow({ blog, close }: { blog: BlogSettings; close: () => void }) {
  const { t } = useTranslation()
  const { shown, changed, edit, save, apply, picture, wrongAddress } = useProfileEdit(blog, close)
  const [leaving, setLeaving] = useState(false)
  const leave = () => (changed ? setLeaving(true) : close())
  return (
    <StudioDialog title={t('home.edit')} close={leave}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <PictureField
          mark={<BlogMark name={shown.name} picture={shown.picture} />}
          hasPicture={shown.picture !== null}
          uploading={picture.isPending}
          upload={(file) => picture.mutate(file)}
          remove={() => {
            picture.reset()
            edit({ picture: null })
          }}
        />
        {picture.isError && (
          <p role="alert" className="window-note">
            {imageErrorMessage(picture.error)}
          </p>
        )}
        <Field label={t('home.name.label')}>
          {(id) => (
            <Input
              id={id}
              required
              autoComplete="off"
              maxLength={MOST.name}
              value={shown.name}
              onChange={(event) => edit({ name: event.target.value })}
            />
          )}
        </Field>
        <Field label={t('home.description.label')}>
          {(id) => (
            <textarea
              id={id}
              className="profile-text"
              rows={4}
              maxLength={MOST.description}
              placeholder={t('home.description.placeholder')}
              value={shown.description}
              onChange={(event) => edit({ description: event.target.value })}
            />
          )}
        </Field>
        {SITES.map(({ field, name, example }) => (
          <Field key={field} label={name}>
            {(id) => (
              <>
                <Input
                  id={id}
                  inputMode="url"
                  autoComplete="off"
                  placeholder={example + t('home.links.id')}
                  aria-invalid={wrongAddress === field || undefined}
                  value={shown[field]}
                  onChange={(event) => edit({ [field]: event.target.value })}
                />
                {wrongAddress === field && (
                  <p role="alert" className="field-problem">
                    {t('home.links.wrong')}
                  </p>
                )}
              </>
            )}
          </Field>
        ))}
        {apply.isError && (
          <p role="alert" className="window-note">
            {errorMessage(apply.error)}
          </p>
        )}
        <div className="window-foot">
          <Button type="button" variant="ghost" onClick={leave}>
            {t('common.cancel')}
          </Button>
          <Button disabled={!changed || !shown.name.trim() || picture.isPending || apply.isPending}>
            {t('home.save')}
          </Button>
        </div>
      </form>
      <AskDialog
        question={
          leaving
            ? {
                title: t('home.leave.title'),
                lines: [t('home.leave.lost')],
                yes: t('home.leave.button'),
                danger: true,
                done: close,
              }
            : null
        }
        close={() => setLeaving(false)}
      />
    </StudioDialog>
  )
}

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="field">
      <label className="field-name" htmlFor={id}>
        {label}
      </label>
      {children(id)}
    </div>
  )
}

function PictureField({
  mark,
  hasPicture,
  uploading,
  upload,
  remove,
}: {
  mark: ReactNode
  hasPicture: boolean
  uploading: boolean
  upload: (file: File) => void
  remove: () => void
}) {
  const { t } = useTranslation()
  const picker = useRef<HTMLInputElement>(null)
  const pick = () => picker.current?.click()
  const pickLabel = t(uploading ? 'home.picture.uploading' : hasPicture ? 'home.picture.change' : 'home.picture.add')
  return (
    <div className="profile-picture" role="group" aria-label={t('home.picture.label')}>
      <input
        type="file"
        hidden
        ref={picker}
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) upload(file)
          event.target.value = ''
        }}
      />
      <button type="button" tabIndex={-1} aria-hidden="true" disabled={uploading} onClick={pick}>
        {mark}
        <ImagePlus />
      </button>
      <Button type="button" variant="secondary" size="sm" disabled={uploading} onClick={pick}>
        {pickLabel}
      </Button>
      {hasPicture && (
        <Button type="button" variant="ghost" size="sm" disabled={uploading} onClick={remove}>
          {t('home.picture.remove')}
        </Button>
      )}
    </div>
  )
}
