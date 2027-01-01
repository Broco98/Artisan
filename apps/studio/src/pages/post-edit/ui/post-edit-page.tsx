import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import type { JSONContent } from '@tiptap/core'
import { ArrowUpRight, Check, Ellipsis, ImagePlus, Link2, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, categoryTrail } from '@/entities/category'
import { meQuery } from '@/entities/owner'
import { PostAccess, accessOf, postAddress, postQuery, type Access } from '@/entities/post'
import { ConflictDialog, useReload } from '@/features/autosave'
import { ReaderButton } from '@/features/see-as-reader'
import type { Post } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { formatDate } from '@/shared/lib/format'
import { AskDialog } from '@/shared/ui/ask-dialog'
import { Button } from '@/shared/ui/button'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/shared/ui/menu'
import { useNotice } from '@/shared/ui/notice'
import { PagePath, PathLink } from '@/shared/ui/page-path'
import { TopBar } from '@/shared/ui/top-bar'
import { useReaderSight } from '../model/use-reader-sight'
import { usePostEditing, type Draft } from '../model/use-post-editing'
import { CategoryPick } from './category-select'
import { CoverPicker } from './cover-picker'
import './post-edit.css'
import { PostEditor } from './post-editor'
import { PublishWindow } from './publish-window'
import { ReaderChoice } from './reader-choice'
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
          <PagePath>
            <PathLink to="/posts" search={true}>
              {t('posts.title')}
            </PathLink>
          </PagePath>
        </TopBar>
        <main className="page">
          <p role="alert" className="text-destructive">
            {errorMessage(post.error, { not_found: t('postEdit.notFound') })}
          </p>
        </main>
      </>
    )
  }
  if (!post.isFetchedAfterMount || !post.data) return <TopBar always>{null}</TopBar>
  return <PostForm key={post.data.id} post={post.data} />
}

function PostPath({ categoryId, title }: { categoryId: string | null; title: string }) {
  const { t } = useTranslation()
  const { data: tree } = useQuery(categoriesQuery)
  const trail = categoryId === null ? [] : categoryTrail(tree?.categories ?? [], categoryId)
  return (
    <PagePath here={title.trim() || t('posts.untitled')}>
      {categoryId === null && <CategoryStep id="none" name={t('postEdit.category.none')} />}
      {trail.map(({ id, name }) => (
        <CategoryStep key={id} id={id} name={name} />
      ))}
    </PagePath>
  )
}

function CategoryStep({ id, name }: { id: string; name: string }) {
  return (
    <PathLink to="/posts" search={(now) => ({ ...now, category: id })}>
      {name}
    </PathLink>
  )
}

function PostForm({ post }: { post: Post }) {
  const reload = useReload(post)
  return <PostFields key={reload.key} initialPost={reload.value} onLoad={reload.load} />
}

type Window = 'cover' | 'publish' | 'public'

function nothingWrittenYet({ title, body }: Post): boolean {
  const blocks = (body as JSONContent).content ?? []
  return title === '' && blocks.every((block) => block.type === 'paragraph' && !block.content?.length)
}

function PostFields({ initialPost, onLoad }: { initialPost: Post; onLoad: (post: Post) => void }) {
  const { t } = useTranslation()
  const editing = usePostEditing(initialPost, onLoad)
  const { serverPost, autosave, publish, unpublish, removing, categoryId, cover, title } = editing
  const { data: me } = useQuery(meQuery)
  const address = serverPost.number && me ? postAddress(me.public_url, serverPost.number) : null
  const [opened, setOpened] = useState<Window | null>(null)
  const [snapshot, setSnapshot] = useState<Draft>(editing.snapshot)
  const say = useNotice()
  const hasUnsaved = ['pending', 'saving', 'error'].includes(autosave.status)
  const access = accessOf({ ...serverPost, has_changes: serverPost.has_changes || hasUnsaved })
  const saveFailed = !removing && (autosave.status === 'error' || autosave.status === 'conflict')
  const sight = useReaderSight(editing, access)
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
      say(t('postEdit.publish.copied'))
    } catch {
      window.prompt(t('postEdit.publish.address'), address)
    }
  }
  return (
    <>
      <TopBar always>
        <PostPath categoryId={categoryId} title={title} />
        <div className="bar-end">
          <span
            role="status"
            className={'saving ' + (saveFailed ? 'failed' : '')}
            title={autosave.status === 'error' ? t('postEdit.save.retryHelp') : undefined}
          >
            {!saveFailed && editing.status && (autosave.status === 'saved' && !removing ? <Check /> : <RefreshCw />)}
            <span className="name">{editing.status}</span>
          </span>
          <ReaderButton />
          <PublishButton
            access={access}
            disabled={removing || (editing.uploading && access === 'private')}
            open={() => open('publish')}
          />
          <PostMenu
            address={access === 'private' ? null : address}
            hasCover={!!cover}
            removing={removing}
            copy={copy}
            changeCover={() => open('cover')}
            remove={() => (serverPost.state === 'public' ? open('public') : editing.startRemove())}
          />
        </div>
      </TopBar>
      <PostEditor initialContent={initialPost.body} onChange={editing.changeBody} trackUpload={editing.trackUpload} locked={removing}>
        <h1 className="sr-only">{t('posts.new')}</h1>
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
        <TitleBox value={title} onChange={editing.changeTitle} autoFocus={nothingWrittenYet(initialPost)} />
        {cover && (
          <button className="cover" aria-label={t('postEdit.cover.change')} onClick={() => open('cover')}>
            <img alt="" src={cover} />
            <span>{t('postEdit.cover.change')}</span>
          </button>
        )}
      </PostEditor>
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
      <ReaderChoice sight={sight} access={access} copy={copy} />
      {opened === 'publish' && (
        <PublishWindow
          editing={editing}
          access={access}
          body={snapshot.body}
          address={address}
          copy={copy}
          published={() => {
            setOpened(null)
            sight.showPublished()
          }}
          close={() => setOpened(null)}
        />
      )}
      {opened === 'public' && (
        <AskDialog
          question={{ title: t('trash.publicTitle'), lines: [t('trash.publicHelp')] }}
          close={() => setOpened(null)}
        />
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
    </>
  )
}

function PublishButton({ access, disabled, open }: { access: Access; disabled?: boolean; open: () => void }) {
  const { t } = useTranslation()
  return (
    <Button variant={access === 'changed' ? 'default' : 'secondary'} disabled={disabled} onClick={open}>
      {t(`postEdit.publish.${access}`)}
    </Button>
  )
}

function PostMenu({
  address,
  hasCover,
  removing,
  copy,
  changeCover,
  remove,
}: {
  address: string | null
  hasCover: boolean
  removing: boolean
  copy: () => Promise<void>
  changeCover: () => void
  remove: () => void
}) {
  const { t } = useTranslation()
  const next = useRef<(() => void) | null>(null)
  return (
    <Menu>
      <MenuTrigger className="round" aria-label={t('postEdit.menu')}>
        <Ellipsis />
      </MenuTrigger>
      <MenuContent
        align="end"
        onCloseAutoFocus={() => {
          next.current?.()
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
        <MenuItem onSelect={() => (next.current = changeCover)}>
          <ImagePlus />
          {hasCover ? t('postEdit.cover.change') : t('postEdit.cover.add')}
        </MenuItem>
        <MenuItem danger disabled={removing} onSelect={() => (next.current = remove)}>
          <Trash2 />
          {t('postEdit.delete.button')}
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}
