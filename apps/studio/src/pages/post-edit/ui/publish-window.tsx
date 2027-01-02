import { useQuery } from '@tanstack/react-query'
import type { JSONContent } from '@tiptap/core'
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
  published,
  close,
}: {
  editing: ReturnType<typeof usePostEditing>
  access: Access
  body: JSONContent
  published: () => void
  close: () => void
}) {
  const { t } = useTranslation()
  const { publish, title, cover, categoryId, uploading, publishProblem } = editing
  const tree = useQuery({ ...categoriesQuery, refetchOnMount: 'always' })
  const path = categoryPath(flattenCategories(tree.data?.categories ?? []), categoryId)
  const checkingPath = tree.isFetching || tree.isPending
  const busy = publish.isPending
  const name = t(access === 'private' ? 'postEdit.publish.private' : 'postEdit.publish.changed')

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
      title={name}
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
      {(publishProblem ?? blocked) ? (
        <p role="alert" className="window-note">
          {publishProblem ?? blocked}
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
        {settled ? (
          <Button variant="secondary" onClick={close}>
            {t('common.done')}
          </Button>
        ) : (
          <Button disabled={busy || checkingPath || !path || blocked !== null} onClick={() => editing.startPublish(published)}>
            {busy ? t('postEdit.publish.processing') : name}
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
