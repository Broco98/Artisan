import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Monitor, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { meQuery } from '@/entities/owner'
import { previewPost } from '@/entities/post'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import { errorMessage } from '@/shared/lib/error-message'
import type { Draft } from '../model/use-post-editing'

export function PostPreview({
  post,
  path,
  close,
  publish,
}: {
  post: Draft
  path?: string
  close: () => void
  publish: () => void
}) {
  const { t } = useTranslation()
  const [phone, setPhone] = useState(false)
  const owner = useQuery(meQuery)
  const preview = useQuery({
    queryKey: ['posts', 'preview', post.body],
    queryFn: () => previewPost(post.body),
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  })
  return (
    <StudioDialog wide title={t('postEdit.preview.title')} close={close}>
      <div className="row previewModes">
        <div className="views">
          <button
            className={'icon ' + (!phone ? 'active' : '')}
            aria-label={t('postEdit.preview.desktop')}
            onClick={() => setPhone(false)}
          >
            <Monitor />
          </button>
          <button
            className={'icon ' + (phone ? 'active' : '')}
            aria-label={t('postEdit.preview.phone')}
            onClick={() => setPhone(true)}
          >
            <Smartphone />
          </button>
        </div>
        <button className="primary" onClick={publish} disabled={!preview.data}>
          {t('postEdit.publish.start')}
        </button>
      </div>
      <div className="scroll">
        {preview.isPending ? (
          <p>{t('postEdit.preview.loading')}</p>
        ) : preview.isError ? (
          <p role="alert">{errorMessage(preview.error)}</p>
        ) : (
          <article className={'paper artisan-editor ' + (phone ? 'phone' : '')}>
            {post.cover && <img src={post.cover} alt="" className="hero" />}
            <div className="meta">{path ?? t('postEdit.category.none')}</div>
            <h1>{post.title || t('posts.untitled')}</h1>
            <div className="byline">
              {owner.data?.blog_name} · {t('posts.readingTime', { minutes: preview.data.reading_minutes })}
            </div>
            <div className="post-body" dangerouslySetInnerHTML={{ __html: preview.data.html }} />
          </article>
        )}
      </div>
    </StudioDialog>
  )
}
