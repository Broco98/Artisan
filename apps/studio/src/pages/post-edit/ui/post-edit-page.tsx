import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowUpRight, Copy, Eye, EyeOff, Globe, ImagePlus, LockKeyhole, Send, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, flattenCategories } from '@/entities/category'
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

const alwaysRefetchOnOpen = { refetchOnMount: 'always', refetchOnWindowFocus: false } as const

export function PostEditPage() {
  const { t } = useTranslation()
  const { postId } = route.useParams()
  const post = useQuery({ ...postQuery(postId), ...alwaysRefetchOnOpen })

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
  const { t } = useTranslation()
  const editing = usePostEditing(initialPost, onLoad)
  const { serverPost, autosave, publish, unpublish, remove, categoryId, cover, title } = editing
  const tree = useQuery(categoriesQuery)
  const path = flattenCategories(tree.data?.categories ?? [])
    .find((item) => item.category.id === categoryId)
    ?.path.join(' › ')
  const [panel, setPanel] = useState<'cover' | 'preview' | 'publish' | null>(null)
  const [snapshot, setSnapshot] = useState<Draft>()
  const [copied, setCopied] = useState(false)
  const isPublic = serverPost.state === 'public'
  const busy = publish.isPending || unpublish.isPending
  function show(which: typeof panel) {
    publish.reset()
    unpublish.reset()
    setSnapshot(editing.snapshot())
    setPanel(which)
  }
  useEffect(() => {
    if (publish.isSuccess || unpublish.isSuccess || autosave.conflict) setPanel(null)
  }, [publish.isSuccess, unpublish.isSuccess, autosave.conflict])
  async function copy() {
    if (!serverPost.number) return
    const url = location.origin + postAddress(serverPost.number)
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('글 주소', url)
    }
  }
  return (
    <main className="editing">
      <header className="topbar">
        <Link to="/posts" search={true} className="backList row" aria-label="글 목록으로">
          <ArrowLeft />
          <span>글 목록</span>
        </Link>
        <div className="row right">
          {isPublic && serverPost.number && (
            <>
              <a
                className="icon"
                aria-label={'현재 발행본 보기 ' + postAddress(serverPost.number)}
                href={postAddress(serverPost.number)}
                target="_blank"
                rel="noopener"
              >
                <ArrowUpRight />
              </a>
              <button className="icon" aria-label="링크 복사" onClick={copy}>
                <Copy />
              </button>
            </>
          )}
          <button className="previewButton" aria-label="독자 미리보기" onClick={() => show('preview')}>
            <Eye />
            <span>미리보기</span>
          </button>
          <button className="primary" onClick={() => show('publish')}>
            {isPublic ? '발행 관리' : '발행하기'}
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
              <strong>고친 내용 있음</strong> · 독자는 다시 발행할 때까지 이전 발행본을 봅니다.
            </p>
          )}
          {cover && (
            <button className="hero" aria-label="표지 교체" onClick={() => show('cover')}>
              <img className="print" alt="" src={cover} />
              <span>표지 바꾸기</span>
            </button>
          )}
          <div className="meta">
            <CategorySelect value={categoryId} onChange={editing.changeCategory} />
            <button className="changeCover addCover" onClick={() => show('cover')}>
              <ImagePlus />
              {cover ? '표지 바꾸기' : '표지 추가'}
            </button>
          </div>
          <textarea
            rows={1}
            aria-label={t('postEdit.titleLabel')}
            placeholder="제목"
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
                  블로그 공개
                </>
              ) : (
                <>
                  <LockKeyhole />
                  나만 보기
                </>
              )}
            </span>
            {new Date(initialPost.created_at).toLocaleDateString('ko-KR')}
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
          <PostEditor initialContent={initialPost.body} onChange={editing.changeBody} />
        </div>
      </div>
      {copied && (
        <div role="status" className="toast">
          글 주소를 복사했어요.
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
          title={isPublic ? '발행 관리' : '내 블로그에 발행'}
          close={() => {
            if (!busy) setPanel(null)
          }}
        >
          <div className="sample">
            {cover && <img className="print" src={cover} alt="" />}
            <h3>{title || '제목 없는 글'}</h3>
            <p>
              {snapshot.body.content
                ?.find((n) => n.type === 'paragraph' && n.content?.length)
                ?.content?.map((n) => n.text)
                .join('')}
            </p>
          </div>
          <label>
            카테고리
            <CategorySelect value={categoryId} onChange={editing.changeCategory} />
          </label>
          <NewCategory select={editing.changeCategory} />
          <p className="sub">
            {path
              ? path + ' 경로와 이 글만 공개됩니다. 같은 카테고리의 다른 글은 공개되지 않아요.'
              : '발행하려면 카테고리를 골라 주세요.'}
          </p>
          {isPublic && serverPost.number && <PostAddress number={serverPost.number} />}
          {editing.problem && <p role="alert">{editing.problem}</p>}
          {(!title.trim() || !hasContent(snapshot.body)) && <small>제목과 본문을 입력해 주세요.</small>}
          <div className="row end">
            {isPublic && (
              <button disabled={busy} onClick={editing.startUnpublish}>
                <EyeOff />
                비공개로 바꾸기
              </button>
            )}
            <button
              disabled={busy || !categoryId || !title.trim() || !hasContent(snapshot.body)}
              className="primary"
              onClick={editing.startPublish}
            >
              <Send />
              {busy ? '처리 중…' : serverPost.number ? '다시 발행' : '발행'}
            </button>
          </div>
        </StudioDialog>
      )}
      <ConflictDialog
        open={!!autosave.conflict}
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
  const [adding, setAdding] = useState(false)
  const { create, mutation } = useCategories()
  if (!adding)
    return (
      <button className="addCategory" onClick={() => setAdding(true)}>
        + 새 카테고리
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
        새 카테고리 이름
        <input required name="name" />
      </label>
      {mutation.isError && <p role="alert">{errorMessage(mutation.error)}</p>}
      <button disabled={mutation.isPending}>추가</button>
    </form>
  )
}

function PostAddress({ number }: { number: number }) {
  const { t } = useTranslation()
  const address = postAddress(number)
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-sm">
      <span className="shrink-0 text-muted-foreground">{t('postEdit.publish.address')}</span>
      <a href={address} target="_blank" rel="noopener" className="truncate text-primary underline underline-offset-4">
        {window.location.origin}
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
