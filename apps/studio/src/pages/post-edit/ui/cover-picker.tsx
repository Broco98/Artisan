import type { JSONContent } from '@tiptap/core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, Upload } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { coverPresetsQuery } from '@/entities/post'
import { imageErrorMessage, uploadImage } from '@/features/image-upload'
import { Button } from '@/shared/ui/button'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import type { Draft } from '../model/use-post-editing'

export function CoverPicker({
  post,
  select,
  close,
}: {
  post: Draft
  select: (url: string | null) => void
  close: () => void
}) {
  const { t } = useTranslation('translation', { keyPrefix: 'postEdit.coverPicker' })
  const presets = useQuery(coverPresetsQuery)
  const names: Record<string, string> = t('presets', { returnObjects: true })
  const picker = useRef<HTMLInputElement>(null)
  const upload = useMutation({ mutationFn: uploadImage })
  const images = Array.from(
    new Set(
      figuresIn(post.body).flatMap(({ attrs }) => (typeof attrs?.src === 'string' ? [attrs.src] : [])),
    ),
  )
  function option(url: string, name: string) {
    return (
      <button key={url} aria-label={name} aria-pressed={post.cover === url} onClick={() => select(url)}>
        <img src={url} alt="" />
        {url === post.cover && <Check />}
      </button>
    )
  }
  return (
    <StudioDialog title={t('title')} close={close}>
      {presets.isError && (
        <Button variant="outline" className="mt-4" onClick={() => presets.refetch()}>
          {t('retry')}
        </Button>
      )}
      <div className="cover-choices">
        {presets.data?.map((url, index) => {
          const key = url.split('/').pop()?.split('.')[0] ?? ''
          return option(url, names[key] ?? t('defaultPreset', { number: index + 1 }))
        })}
      </div>
      {images.length > 0 && (
        <div className="field">
          <h3 className="field-name">{t('bodyImages')}</h3>
          <div className="cover-choices">{images.map((url, i) => option(url, t('bodyImage', { number: i + 1 })))}</div>
        </div>
      )}
      <input
        type="file"
        hidden
        ref={picker}
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) upload.mutate(file, { onSuccess: (image) => select(image.url) })
          event.target.value = ''
        }}
      />
      {upload.isError && (
        <p role="alert" className="window-note">
          {imageErrorMessage(upload.error)}
        </p>
      )}
      <div className="window-foot">
        {post.cover && (
          <Button variant="ghost-destructive" size="sm" className="apart" onClick={() => select(null)}>
            {t('remove')}
          </Button>
        )}
        <Button variant="secondary" disabled={upload.isPending} onClick={() => picker.current?.click()}>
          <Upload />
          {upload.isPending ? t('uploading') : t('select')}
        </Button>
      </div>
    </StudioDialog>
  )
}

function figuresIn(node: JSONContent): JSONContent[] {
  return node.type === 'figure' ? [node] : (node.content ?? []).flatMap(figuresIn)
}
