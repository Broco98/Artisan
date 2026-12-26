import { useQuery } from '@tanstack/react-query'
import type { JSONContent } from '@tiptap/core'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, categoryPath, flattenCategories } from '@/entities/category'
import type { Access } from '@/entities/post'
import { withSubjectParticle } from '@/shared/lib/korean'
import { Button } from '@/shared/ui/button'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import type { usePostEditing } from '../model/use-post-editing'
import { CategorySelect } from './category-select'

export function PublishWindow({
  editing,
  access,
  body,
  address,
  copy,
  published,
  close,
}: {
  editing: ReturnType<typeof usePostEditing>
  access: Access
  body: JSONContent
  address: string | null
  copy: () => Promise<void>
  published: () => void
  close: () => void
}) {
  const { t } = useTranslation()
  const { publish, unpublish, title, cover, categoryId, uploading, problem } = editing
  const heading = useRef<HTMLHeadingElement>(null)
  const tree = useQuery({ ...categoriesQuery, refetchOnMount: 'always' })
  const path = categoryPath(flattenCategories(tree.data?.categories ?? []), categoryId)
  const checkingPath = tree.isFetching || tree.isPending
  const busy = publish.isPending || unpublish.isPending
  useEffect(() => {
    if (unpublish.isSuccess) heading.current?.focus()
  }, [unpublish.isSuccess])

  if (unpublish.isSuccess) {
    return (
      <StudioDialog title={t('postEdit.publish.unpublished')} titleRef={heading} close={close}>
        <p className="window-note">{t('postEdit.publish.unpublishedHelp')}</p>
        <div className="window-foot">
          <Button variant="secondary" onClick={close}>
            {t('common.done')}
          </Button>
        </div>
      </StudioDialog>
    )
  }

  const text = firstText(body)
  const lacking = [
    !title.trim() && t('postEdit.titleLabel'),
    !hasContent(body) && t('postEdit.body'),
    !categoryId && t('postEdit.category.label'),
  ].filter((name) => name !== false)
  const unavailablePath = tree.isError || (categoryId !== null && !path)
  const blocked = uploading
    ? t('postEdit.publish.uploading')
    : lacking.length > 0
      ? t('postEdit.publish.lacking', { what: withSubjectParticle(lacking.join(', ')) })
      : !checkingPath && unavailablePath
        ? t('postEdit.publish.unavailablePath')
        : null
  const settled = access === 'public'
  const note = {
    private: path ? t('postEdit.publish.scope', { path }) : null,
    public: t('postEdit.publish.settled'),
    changed: t('postEdit.publish.changedHelp'),
  }[access]

  return (
    <StudioDialog
      title={t(`postEdit.publish.${access}`)}
      titleRef={heading}
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="sample">
        {cover && <img src={cover} alt="" />}
        <div>
          <b>{title.trim() ? title : <span className="untitled">{t('posts.untitled')}</span>}</b>
          {text && <p>{text}</p>}
        </div>
      </div>
      <div className="field">
        <span className="field-name">{t('postEdit.category.label')}</span>
        <CategorySelect value={categoryId} onChange={editing.changeCategory} />
      </div>
      {access !== 'private' && address && (
        <div className="field">
          <span className="field-name">{t('postEdit.publish.address')}</span>
          <div className="address">
            <a className="name" href={address} target="_blank" rel="noopener">
              {address}
            </a>
            <Button variant="ghost" size="sm" onClick={() => void copy()}>
              {t('postEdit.publish.copy')}
            </Button>
          </div>
        </div>
      )}
      {(problem ?? blocked) ? (
        <p role="alert" className="window-note">
          {problem ?? blocked}
        </p>
      ) : (
        <p className="window-note">{checkingPath ? t('postEdit.publish.checkingPath') : note}</p>
      )}
      {tree.isError && !checkingPath && (
        <Button variant="outline" size="sm" className="mt-2" onClick={() => tree.refetch()}>
          {t('common.reload')}
        </Button>
      )}
      <div className="window-foot">
        {access !== 'private' && (
          <Button variant="ghost-destructive" size="sm" className="apart" disabled={busy} onClick={editing.startUnpublish}>
            {t('postEdit.publish.unpublish')}
          </Button>
        )}
        {settled ? (
          <Button variant="secondary" disabled={busy} onClick={close}>
            {t('common.done')}
          </Button>
        ) : (
          <Button disabled={busy || checkingPath || !path || blocked !== null} onClick={() => editing.startPublish(published)}>
            {busy ? t('postEdit.publish.processing') : t(`postEdit.publish.${access}`)}
          </Button>
        )}
      </div>
    </StudioDialog>
  )
}

function hasContent(node: JSONContent): boolean {
  return !!(node.text?.trim() || node.type === 'figure' || node.content?.some(hasContent))
}

function firstText({ content = [] }: JSONContent): string | undefined {
  for (const node of content) {
    if (node.type !== 'paragraph' && node.type !== 'nested') continue
    const text = node.type === 'nested' ? firstText(node) : node.content?.map((each) => each.text ?? '').join('')
    if (text) return text
  }
}
