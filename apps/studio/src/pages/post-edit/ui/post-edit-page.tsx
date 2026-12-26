import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link, useSearch } from '@tanstack/react-router'
import { ArrowLeft, ArrowUpRight, Ellipsis, Eye, ImagePlus, Link2, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, flattenCategories } from '@/entities/category'
import { meQuery } from '@/entities/owner'
import { PostAccess, accessOf, postAddress, postQuery, type Access } from '@/entities/post'
import { ConflictDialog, useReload } from '@/features/autosave'
import type { Post } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { formatDate } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/shared/ui/menu'
import { TopBar } from '@/shared/ui/top-bar'
import { usePostEditing, type Draft } from '../model/use-post-editing'
import { CategoryPick } from './category-select'
import { CoverPicker } from './cover-picker'
import { DeletePost } from './delete-post'
import './post-edit.css'
import { PostEditor } from './post-editor'
import { PostPreview } from './post-preview'
import { PublishWindow } from './publish-window'
import { TitleBox } from './title-box'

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
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [postId])

  if (post.isError) {
    return (
      <>
        <TopBar always>
          <BackToList />
        </TopBar>
        <main className="page">
          <p role="alert" className="text-destructive">
            {errorMessage(post.error, { not_found: t('postEdit.notFound') })}
          </p>
        </main>
      </>
    )
  }
  if (!post.isFetchedAfterMount || !post.data) return null
  return <PostForm key={post.data.id} post={post.data} />
}

function BackToList() {
  const { t } = useTranslation()
  const { category } = useSearch({ from: '/owner' })
  const tree = useQuery(categoriesQuery)
  const chosen = flattenCategories(tree.data?.categories ?? []).find((item) => item.category.id === category)
  return (
    <Link to="/posts" search={true} className="back" aria-label={t('postEdit.backLabel')}>
      <ArrowLeft />
      <span className="name">
        {category === 'none' ? t('postEdit.category.none') : (chosen?.category.name ?? t('posts.title'))}
      </span>
    </Link>
  )
}

function PostForm({ post }: { post: Post }) {
  const reload = useReload(post)
  return <PostFields key={reload.key} initialPost={reload.value} onLoad={reload.load} />
}

type Window = 'cover' | 'preview' | 'publish' | 'delete'

function PostFields({ initialPost, onLoad }: { initialPost: Post; onLoad: (post: Post) => void }) {
  const { t } = useTranslation()
  const editing = usePostEditing(initialPost, onLoad)
  const { serverPost, autosave, publish, unpublish, remove, categoryId, cover, title } = editing
  const { data: me } = useQuery(meQuery)
  const address = serverPost.number && me ? postAddress(me.public_url, serverPost.number) : null
  const [opened, setOpened] = useState<Window | null>(null)
  const [snapshot, setSnapshot] = useState<Draft>(editing.snapshot)
  const [copied, setCopied] = useState(false)
  const hasUnsaved = ['pending', 'saving', 'error'].includes(autosave.status)
  const access = accessOf({ ...serverPost, has_changes: serverPost.has_changes || hasUnsaved })
  const saveFailed = autosave.status === 'error' || autosave.status === 'conflict'
  function open(window: Window) {
    publish.reset()
    unpublish.reset()
    setSnapshot(editing.snapshot())
    setOpened(window)
  }
  useEffect(() => {
    if (autosave.conflict) setOpened(null)
  }, [autosave.conflict])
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
    <>
      <TopBar always>
        <BackToList />
        <span
          role="status"
          className={'saving ' + (saveFailed ? 'failed' : '')}
          title={autosave.status === 'error' ? t('postEdit.save.retryHelp') : undefined}
        >
          {editing.status}
        </span>
        <Button
          variant="ghost"
          size="sm"
          aria-label={t('postEdit.preview.button')}
          disabled={editing.uploading}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => open('preview')}
        >
          <Eye />
          <span className="wide-only">{t('postEdit.preview.button')}</span>
        </Button>
        <PublishButton access={access} disabled={editing.uploading && access === 'private'} open={() => open('publish')} />
        <PostMenu
          address={access === 'private' ? null : address}
          hasCover={!!cover}
          removing={remove.isPending}
          copy={copy}
          open={open}
        />
      </TopBar>
      <PostEditor initialContent={initialPost.body} onChange={editing.changeBody} trackUpload={editing.trackUpload}>
        <h1 className="sr-only">{t('posts.new')}</h1>
        {remove.isError && (
          <p role="alert" className="mb-4 text-destructive">
            {errorMessage(remove.error)}
          </p>
        )}
        <div className="sheet-head">
          <div className="sheet-facts">
            <CategoryPick value={categoryId} onChange={editing.changeCategory} />
            <time dateTime={initialPost.created_at}>{formatDate(initialPost.created_at)}</time>
            <PostAccess access={access} />
          </div>
          {!cover && (
            <button className="add-cover" onClick={() => open('cover')}>
              <ImagePlus />
              {t('postEdit.cover.add')}
            </button>
          )}
        </div>
        <TitleBox value={title} onChange={editing.changeTitle} />
        {cover && (
          <button className="cover" aria-label={t('postEdit.cover.change')} onClick={() => open('cover')}>
            <img alt="" src={cover} />
            <span>{t('postEdit.cover.change')}</span>
          </button>
        )}
      </PostEditor>
      {copied &&
        createPortal(
          <div role="status" className="toast">
            {t('postEdit.publish.copied')}
          </div>,
          document.body,
        )}
      {opened === 'cover' && (
        <CoverPicker
          post={snapshot}
          close={() => setOpened(null)}
          select={(url) => {
            editing.changeCover(url)
            setOpened(null)
          }}
        />
      )}
      {opened === 'preview' && (
        <PostPreview
          id={initialPost.id}
          post={snapshot}
          close={() => setOpened(null)}
          actions={<PublishButton access={access} open={() => open('publish')} />}
        />
      )}
      {opened === 'publish' && (
        <PublishWindow
          editing={editing}
          access={access}
          body={snapshot.body}
          address={address}
          close={() => setOpened(null)}
        />
      )}
      <DeletePost
        open={opened === 'delete'}
        state={serverPost.state}
        close={() => setOpened(null)}
        confirm={() => {
          autosave.discard()
          remove.mutate()
        }}
      />
      <ConflictDialog
        open={!unpublish.isPending && !!autosave.conflict}
        onOverwrite={() => {
          if (autosave.conflict) void editing.overwrite(autosave.conflict)
        }}
        onLoad={() => {
          if (autosave.conflict) editing.load(autosave.conflict)
        }}
      />
    </>
  )
}

function PublishButton({ access, disabled, open }: { access: Access; disabled?: boolean; open: () => void }) {
  const { t } = useTranslation()
  return (
    <Button variant={access === 'public' ? 'ghost' : 'default'} disabled={disabled} onClick={open}>
      {t(`postEdit.publish.${access}`)}
    </Button>
  )
}

function PostMenu({
  address,
  hasCover,
  removing,
  copy,
  open,
}: {
  address: string | null
  hasCover: boolean
  removing: boolean
  copy: () => Promise<void>
  open: (window: Window) => void
}) {
  const { t } = useTranslation()
  const next = useRef<Window | null>(null)
  return (
    <Menu>
      <MenuTrigger className="round" aria-label={t('postEdit.menu')}>
        <Ellipsis />
      </MenuTrigger>
      <MenuContent
        align="end"
        onCloseAutoFocus={() => {
          if (next.current) open(next.current)
          next.current = null
        }}
      >
        {address && (
          <>
            <MenuItem asChild>
              <a href={address} target="_blank" rel="noopener">
                <ArrowUpRight />
                {t('postEdit.publish.view')}
              </a>
            </MenuItem>
            <MenuItem onSelect={() => void copy()}>
              <Link2 />
              {t('postEdit.publish.copy')}
            </MenuItem>
          </>
        )}
        <MenuItem onSelect={() => (next.current = 'cover')}>
          <ImagePlus />
          {hasCover ? t('postEdit.cover.change') : t('postEdit.cover.add')}
        </MenuItem>
        <MenuItem danger disabled={removing} onSelect={() => (next.current = 'delete')}>
          <Trash2 />
          {t('postEdit.delete.button')}
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}
