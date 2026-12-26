import { useQuery } from '@tanstack/react-query'
import type { JSONContent } from '@tiptap/core'
import { ArrowUpRight, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, categoryPath, flattenCategories } from '@/entities/category'
import type { Access } from '@/entities/post'
import { useCategories } from '@/features/manage-categories'
import { errorMessage } from '@/shared/lib/error-message'
import { withSubjectParticle } from '@/shared/lib/korean'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import type { usePostEditing } from '../model/use-post-editing'
import { CategorySelect } from './category-select'

export function PublishWindow({
  editing,
  access,
  body,
  address,
  close,
}: {
  editing: ReturnType<typeof usePostEditing>
  access: Access
  body: JSONContent
  address: string | null
  close: () => void
}) {
  const { t } = useTranslation()
  const { publish, unpublish, title, cover, categoryId, uploading, problem } = editing
  const heading = useRef<HTMLHeadingElement>(null)
  const tree = useQuery({ ...categoriesQuery, refetchOnMount: 'always' })
  const path = categoryPath(flattenCategories(tree.data?.categories ?? []), categoryId)
  const checkingPath = tree.isFetching || tree.isPending
  const busy = publish.isPending || unpublish.isPending
  const finished = publish.isSuccess ? 'published' : unpublish.isSuccess ? 'unpublished' : null
  useEffect(() => {
    if (finished) heading.current?.focus()
  }, [finished])

  if (finished) {
    return (
      <StudioDialog title={t(`postEdit.publish.${finished}`)} titleRef={heading} close={close}>
        {finished === 'published' && address ? (
          <PostAddress address={address} />
        ) : (
          <p className="window-note">{t('postEdit.publish.unpublishedHelp')}</p>
        )}
        <div className="window-foot">
          {finished === 'published' && address && (
            <Button variant="ghost" size="sm" asChild>
              <a href={address} target="_blank" rel="noopener">
                <ArrowUpRight />
                {t('postEdit.publish.view')}
              </a>
            </Button>
          )}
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
        <NewCategory select={editing.changeCategory} />
      </div>
      {access !== 'private' && address && (
        <div className="field">
          <span className="field-name">{t('postEdit.publish.address')}</span>
          <PostAddress address={address} />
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
          <Button disabled={busy || checkingPath || !path || blocked !== null} onClick={editing.startPublish}>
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

function firstText(body: JSONContent): string | undefined {
  return body.content
    ?.find((node) => node.type === 'paragraph' && node.content?.length)
    ?.content?.map((node) => node.text)
    .join('')
}

function NewCategory({ select }: { select: (id: string) => void }) {
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const { create, mutation } = useCategories()
  if (!adding)
    return (
      <button type="button" className="new-category" onClick={() => setAdding(true)}>
        <Plus />
        {t('categories.new')}
      </button>
    )
  return (
    <form
      className="mt-2"
      onSubmit={async (event) => {
        event.preventDefault()
        try {
          const created = await create(String(new FormData(event.currentTarget).get('name')), null)
          if (created) select(created.id)
          setAdding(false)
        } catch {
          return
        }
      }}
    >
      <div className="flex items-center gap-2">
        <Input required autoFocus name="name" aria-label={t('categories.newLabel')} placeholder={t('categories.newLabel')} />
        <Button variant="secondary" className="h-11" disabled={mutation.isPending}>
          {t('categories.create')}
        </Button>
      </div>
      {mutation.isError && (
        <p role="alert" className="window-note">
          {errorMessage(mutation.error)}
        </p>
      )}
    </form>
  )
}

function PostAddress({ address }: { address: string }) {
  const { t } = useTranslation()
  const [result, setResult] = useState<'copied' | 'copyFailed' | null>(null)
  return (
    <div className="address">
      <a className="name" href={address} target="_blank" rel="noopener">
        {address}
      </a>
      <Button
        variant="ghost"
        size="sm"
        onClick={() =>
          navigator.clipboard.writeText(address).then(
            () => setResult('copied'),
            () => setResult('copyFailed'),
          )
        }
      >
        {t(`postEdit.publish.address${result === null ? 'Copy' : result === 'copied' ? 'Copied' : 'CopyFailed'}`)}
      </Button>
    </div>
  )
}
