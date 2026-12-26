import { useQuery } from '@tanstack/react-query'
import { Monitor, Smartphone } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { previewPost } from '@/entities/post'
import { errorMessage } from '@/shared/lib/error-message'
import { Choices } from '@/shared/ui/choices'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import type { Draft } from '../model/use-post-editing'

export function PostPreview({
  id,
  post,
  close,
  actions,
}: {
  id: string
  post: Draft
  close: () => void
  actions: ReactNode
}) {
  const { t } = useTranslation()
  const [onPhone, setOnPhone] = useState(false)
  const preview = useQuery({
    queryKey: ['post-preview', id, post],
    queryFn: () =>
      previewPost(id, { title: post.title, body: post.body, cover: post.cover, category_id: post.categoryId }),
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  })
  return (
    <StudioDialog
      title={t('postEdit.preview.title')}
      close={close}
      className={'preview ' + (onPhone ? 'on-phone' : '')}
      head={
        <>
          <Choices
            label={t('postEdit.preview.width')}
            chosen={onPhone}
            choose={setOnPhone}
            choices={[
              { value: false, name: t('postEdit.preview.desktop'), icon: <Monitor /> },
              { value: true, name: t('postEdit.preview.phone'), icon: <Smartphone /> },
            ]}
          />
          {actions}
        </>
      }
    >
      <div className="glass">
        {preview.isPending ? (
          <p className="m-auto text-muted-foreground">{t('postEdit.preview.loading')}</p>
        ) : preview.isError ? (
          <p role="alert" className="m-auto text-destructive">
            {errorMessage(preview.error)}
          </p>
        ) : (
          <iframe
            title={t('postEdit.preview.frame')}
            srcDoc={preview.data.page}
            onLoad={(event) => {
              const page = event.currentTarget.contentDocument
              if (page) stayOnPage(page, close)
            }}
          />
        )}
      </div>
    </StudioDialog>
  )
}

function stayOnPage(page: Document, close: () => void) {
  const keepLinksInside = (event: Event) => {
    if (!(event.target instanceof page.defaultView!.Element)) return
    if (event.target.closest('[data-copy-link]')) event.stopPropagation()
    const href = event.target.closest('a')?.getAttribute('href')
    if (href === null || href === undefined) return
    event.preventDefault()
    if (href.startsWith('#')) page.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView()
  }
  page.addEventListener('click', keepLinksInside, true)
  page.addEventListener('auxclick', keepLinksInside, true)
  page.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && page.documentElement.dataset.drawer !== 'open') close()
  })
}
