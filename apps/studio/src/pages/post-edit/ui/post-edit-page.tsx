import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowUpRight, Copy, Eye, EyeOff, Globe, ImagePlus, LockKeyhole, Send, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, categoryPath, flattenCategories } from '@/entities/category'
import { meQuery } from '@/entities/owner'
import { postAddress, postQuery } from '@/entities/post'
import { ConflictDialog, SaveStatus, useReload } from '@/features/autosave'
import { useCategories } from '@/features/manage-categories'
import type { Post, PostState } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import { usePostEditing, type Draft } from '../model/use-post-editing'
import { CoverPicker } from './cover-picker'
import { PostPreview } from './post-preview'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/ui/alert-dialog'
import { Button } from '@/shared/ui/button'
import { CategorySelect } from './category-select'
import { PostEditor } from './post-editor'

const route = getRouteApi('/owner/posts/$postId')

const refetchOnlyOnOpen = {
  refetchOnMount: 'always',
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const

export function PostEditPage() {
  const { t } = useTranslation()
  const { postId } = route.useParams()
  const post = useQuery({ ...postQuery(postId), ...refetchOnlyOnOpen })

  if (post.isError) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 p-4 sm:p-6">
        <PostsLink />
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(post.error, { not_found: t('postEdit.notFound') })}
        </p>
      </main>
    )
  }
  if (!post.isFetchedAfterMount || !post.data) return null
  return <PostForm key={post.data.id} post={post.data} />
}

function PostsLink() {
  const { t } = useTranslation()
  return (
    <Link to="/posts" search={true}>
      {t('postEdit.back')}
    </Link>
  )
}

function PostForm({ post }: { post: Post }) {
  const reload = useReload(post)
  return <PostFields key={reload.key} initialPost={reload.value} onLoad={reload.load} />
}

function PostFields({ initialPost, onLoad }: { initialPost: Post; onLoad: (post: Post) => void }) {
  const { t, i18n } = useTranslation()
  const editing = usePostEditing(initialPost, onLoad)
  const { serverPost, autosave, publish, unpublish, remove, categoryId, cover, title } = editing
  const { data: me } = useQuery(meQuery)
  const address = serverPost.number && me ? postAddress(me.public_url, serverPost.number) : null
  const tree = useQuery(categoriesQuery)
  const path = categoryPath(flattenCategories(tree.data?.categories ?? []), categoryId)
  const checkingPath = tree.fetchStatus !== 'idle' || tree.isPending
  const pathConfirmed = tree.isSuccess && !checkingPath && !!path
  const [panel, setPanel] = useState<'cover' | 'preview' | 'publish' | null>(null)
  const [snapshot, setSnapshot] = useState<Draft>()
  const [copied, setCopied] = useState(false)
  const isPublic = serverPost.state === 'public'
  const busy = publish.isPending || unpublish.isPending
  function show(which: typeof panel) {
    if (which === 'publish') void tree.refetch()
    publish.reset()
    unpublish.reset()
    setSnapshot(editing.snapshot())
    setPanel(which)
  }
  useEffect(() => {
    if (publish.isSuccess || unpublish.isSuccess || autosave.conflict) setPanel(null)
  }, [publish.isSuccess, unpublish.isSuccess, autosave.conflict])
  async function copy() {
    if (!address) return
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt(t('postEdit.publish.address'), address)
    }
  }
  return (
    <main className="editing">
      <header className="topbar">
        <Link to="/posts" search={true} className="backList row" aria-label={t('postEdit.backLabel')}>
          <ArrowLeft />
          <span>{t('postEdit.back')}</span>
        </Link>
        <div className="row right">
          {isPublic && address && (
            <>
              <a
                className="icon"
                aria-label={t('postEdit.publish.view', { address })}
                href={address}
                target="_blank"
                rel="noopener"
              >
                <ArrowUpRight />
              </a>
              <button className="icon" aria-label={t('postEdit.publish.copy')} onClick={copy}>
                <Copy />
              </button>
            </>
          )}
          <button
            className="previewButton"
            aria-label={t('postEdit.preview.title')}
            disabled={editing.uploading}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => show('preview')}
          >
            <Eye />
            <span>{t('postEdit.preview.button')}</span>
          </button>
          <button className="primary" disabled={editing.uploading && !isPublic} onClick={() => show('publish')}>
            {isPublic ? t('postEdit.publish.manage') : t('postEdit.publish.start')}
            <ArrowUpRight />
          </button>
        </div>
      </header>
      <div className="scroll">
        <div className="paper">
          {remove.isError && <p role="alert">{errorMessage(remove.error)}</p>}
          {serverPost.state === 'private' && <p className="changeNotice">{t('postEdit.publish.privateHelp')}</p>}
          {serverPost.has_changes && (
            <p className="changeNotice">
              <strong>{t('postEdit.publish.changed')}</strong> · {t('postEdit.publish.changedHelp')}
            </p>
          )}
          {cover && (
            <button className="hero" aria-label={t('postEdit.cover.replace')} onClick={() => show('cover')}>
              <img className="print" alt="" src={cover} />
              <span>{t('postEdit.cover.change')}</span>
            </button>
          )}
          <div className="meta">
            <CategorySelect value={categoryId} onChange={editing.changeCategory} />
            <button className="changeCover addCover" onClick={() => show('cover')}>
              <ImagePlus />
              {cover ? t('postEdit.cover.change') : t('postEdit.cover.add')}
            </button>
          </div>
          <textarea
            rows={1}
            aria-label={t('postEdit.titleLabel')}
            placeholder={t('postEdit.titlePlaceholder')}
            className="title"
            value={title}
            onChange={(e) => editing.changeTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                document.querySelector<HTMLElement>('.artisan-editor .tiptap')?.focus()
              }
            }}
          />
          <div className="byline">
            <span className="visibility">
              {isPublic ? (
                <>
                  <Globe />
                  {t('posts.state.public')}
                </>
              ) : (
                <>
                  <LockKeyhole />
                  {t('posts.state.private')}
                </>
              )}
            </span>
            {new Date(initialPost.created_at).toLocaleDateString(i18n.language)}
            <SaveStatus status={autosave.status} text={editing.status} />
            <DeletePost
              state={serverPost.state}
              pending={remove.isPending}
              onConfirm={() => {
                autosave.discard()
                remove.mutate()
              }}
            />
          </div>
          <PostEditor
            initialContent={initialPost.body}
            onChange={editing.changeBody}
            trackUpload={editing.trackUpload}
          />
        </div>
      </div>
      {copied && (
        <div role="status" className="toast">
          {t('postEdit.publish.copied')}
        </div>
      )}
      {panel === 'cover' && snapshot && (
        <CoverPicker
          post={snapshot}
          close={() => setPanel(null)}
          select={(url) => {
            editing.changeCover(url)
            setPanel(null)
          }}
        />
      )}
      {panel === 'preview' && snapshot && (
        <PostPreview post={snapshot} path={path} close={() => setPanel(null)} publish={() => show('publish')} />
      )}
      {panel === 'publish' && snapshot && (
        <StudioDialog
          title={isPublic ? t('postEdit.publish.manage') : t('postEdit.publish.title')}
          close={() => {
            if (!busy) setPanel(null)
          }}
        >
          <div className="sample">
            {cover && <img className="print" src={cover} alt="" />}
            <h3>{title || t('posts.untitled')}</h3>
            <p>
              {snapshot.body.content
                ?.find((n) => n.type === 'paragraph' && n.content?.length)
                ?.content?.map((n) => n.text)
                .join('')}
            </p>
          </div>
          <label>
            {t('categories.title')}
            <CategorySelect value={categoryId} onChange={editing.changeCategory} />
          </label>
          <NewCategory select={editing.changeCategory} />
          <p className="sub">
            {checkingPath
              ? t('postEdit.publish.checkingPath')
              : tree.isError || (categoryId && !path)
                ? t('postEdit.publish.unavailablePath')
                : path
                  ? t('postEdit.publish.scope', { path })
                  : t('postEdit.publish.needCategory')}
          </p>
          {tree.isError && !checkingPath && <button onClick={() => tree.refetch()}>{t('common.reload')}</button>}
          {isPublic && address && <PostAddress address={address} />}
          {editing.problem && <p role="alert">{editing.problem}</p>}
          {(!title.trim() || !hasContent(snapshot.body)) && <small>{t('postEdit.publish.needContent')}</small>}
          <div className="row end">
            {isPublic && (
              <button disabled={busy} onClick={editing.startUnpublish}>
                <EyeOff />
                {t('postEdit.publish.unpublish')}
              </button>
            )}
            <button
              disabled={busy || editing.uploading || !pathConfirmed || !title.trim() || !hasContent(snapshot.body)}
              className="primary"
              onClick={editing.startPublish}
            >
              <Send />
              {busy
                ? t('postEdit.publish.processing')
                : serverPost.number
                  ? t('postEdit.publish.republish')
                  : t('postEdit.publish.button')}
            </button>
          </div>
        </StudioDialog>
      )}
      <ConflictDialog
        open={!unpublish.isPending && !!autosave.conflict}
        onOverwrite={() => {
          if (autosave.conflict) void editing.overwrite(autosave.conflict)
        }}
        onLoad={() => {
          if (autosave.conflict) editing.load(autosave.conflict)
        }}
      />
    </main>
  )
}

function hasContent(node: Draft['body']): boolean {
  return !!(node.text?.trim() || node.type === 'figure' || node.content?.some(hasContent))
}

function NewCategory({ select }: { select: (id: string) => void }) {
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const { create, mutation } = useCategories()
  if (!adding)
    return (
      <button className="addCategory" onClick={() => setAdding(true)}>
        + {t('categories.new')}
      </button>
    )
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          const created = await create(String(new FormData(e.currentTarget).get('name')), null)
          if (created) select(created.id)
          setAdding(false)
        } catch {
          return
        }
      }}
    >
      <label>
        {t('categories.newLabel')}
        <input required name="name" />
      </label>
      {mutation.isError && <p role="alert">{errorMessage(mutation.error)}</p>}
      <button disabled={mutation.isPending}>{t('common.add')}</button>
    </form>
  )
}

function PostAddress({ address }: { address: string }) {
  const { t } = useTranslation()
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-sm">
      <span className="shrink-0 text-muted-foreground">{t('postEdit.publish.address')}</span>
      <a href={address} target="_blank" rel="noopener" className="truncate text-primary underline underline-offset-4">
        {address}
      </a>
    </p>
  )
}

function DeletePost({ state, pending, onConfirm }: { state: PostState; pending: boolean; onConfirm: () => void }) {
  const { t } = useTranslation()
  const isPublic = state === 'public'
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" disabled={pending}>
          <Trash2 data-icon="inline-start" />
          {t('postEdit.delete.button')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        {isPublic ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('postEdit.delete.publicTitle')}</AlertDialogTitle>
              <AlertDialogDescription className="break-keep">
                {t('postEdit.delete.publicDescription')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('postEdit.delete.close')}</AlertDialogCancel>
            </AlertDialogFooter>
          </>
        ) : (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {state === 'private' ? t('postEdit.delete.privateTitle') : t('postEdit.delete.title')}
              </AlertDialogTitle>
              <AlertDialogDescription>{t('postEdit.delete.description')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('postEdit.delete.cancel')}</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={onConfirm}>
                {t('postEdit.delete.confirm')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  )
}
