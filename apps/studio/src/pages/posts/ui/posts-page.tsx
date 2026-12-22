import { useTranslation } from 'react-i18next'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useLayoutEffect, useRef } from 'react'
import {
  ArrowDownWideNarrow,
  ArrowUpWideNarrow,
  BookOpen,
  Globe,
  LayoutGrid,
  LockKeyhole,
  Rows3,
  SquarePen,
} from 'lucide-react'
import { categoriesQuery, categoryPath, flattenCategories } from '@/entities/category'
import { postsQuery } from '@/entities/post'
import { NewPost } from '@/features/new-post'
import { errorMessage } from '@/shared/lib/error-message'

const positions = new Map<string, number>()

export function PostsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const search = useSearch({ from: '/owner' })
  const { grid, oldest, category } = search
  const tree = useQuery(categoriesQuery)
  const rows = flattenCategories(tree.data?.categories ?? [])
  const selected = rows.find((item) => item.category.id === category)
  const title = category === 'none' ? t('postEdit.category.none') : (selected?.category.name ?? t('posts.title'))
  const total = category === 'none' ? tree.data?.uncategorized : (selected?.category.count ?? tree.data?.total)
  const list = useInfiniteQuery(postsQuery({ category, oldest }))
  const posts = list.data?.pages.flatMap((page) => page.posts) ?? []
  const scroller = useRef<HTMLDivElement>(null)
  const key = JSON.stringify(search)
  useLayoutEffect(() => {
    const scroll = scroller.current
    if (!scroll || list.isPending) return
    scroll.scrollTop = positions.get(key) ?? 0
    return () => {
      positions.set(key, scroll.scrollTop)
    }
  }, [key, list.isPending])
  return (
    <main ref={scroller} className="scroll listing">
      <section className="collection">
        <header className="collectionTools">
          <h1>
            {title} <span>{total}</span>
          </h1>
          <div className="row">
            <button
              className="sortBy"
              onClick={() =>
                navigate({ to: '/posts', search: { ...search, oldest: !oldest || undefined }, replace: true })
              }
            >
              {oldest ? <ArrowUpWideNarrow /> : <ArrowDownWideNarrow />}
              {oldest ? t('posts.oldest') : t('posts.newest')}
            </button>
            <div className="views">
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  aria-label={value ? t('posts.grid') : t('posts.list')}
                  aria-pressed={!!grid === value}
                  className={'icon ' + (!!grid === value ? 'active' : '')}
                  onClick={() =>
                    navigate({ to: '/posts', search: { ...search, grid: value || undefined }, replace: true })
                  }
                >
                  {value ? <LayoutGrid /> : <Rows3 />}
                </button>
              ))}
            </div>
          </div>
          <NewPost category={category} className="primary compactNew">
            <SquarePen />
            {t('posts.new')}
          </NewPost>
        </header>
        {list.isPending ? (
          <p className="empty">{t('common.loading')}</p>
        ) : list.isError ? (
          <div role="alert">
            {errorMessage(list.error)}
            <button onClick={() => list.refetch()}>{t('common.retry')}</button>
          </div>
        ) : !posts.length ? (
          <div className="empty">
            <BookOpen />
            <p>{t('posts.empty')}</p>
            <NewPost category={category} className="primary">
              <SquarePen />
              {t('posts.first')}
            </NewPost>
          </div>
        ) : (
          <div className={grid ? 'publicList' : 'postRows'}>
            {posts.map((post) => {
              const name = post.title.trim() || t('posts.untitled')
              const path = categoryPath(rows, post.category_id) ?? t('postEdit.category.none')
              const published = post.state === 'public'
              return (
                <button
                  className="postItem"
                  key={post.id}
                  onClick={() => navigate({ to: '/posts/$postId', params: { postId: post.id }, search: true })}
                >
                  {(grid || post.cover) && (
                    <div className="thumbnail">
                      {post.cover ? (
                        <img className="print" loading="lazy" src={post.cover} alt="" />
                      ) : (
                        <strong>{name}</strong>
                      )}
                    </div>
                  )}
                  <div className="summary">
                    <div className="postMeta">
                      <span>{path}</span>
                    </div>
                    <h3>{name}</h3>
                    <p>{post.excerpt}</p>
                    <div className="postDetails">
                      <span>{new Date(post.created_at).toLocaleDateString(i18n.language)}</span>
                      <i />
                      <span className="duration">{t('posts.readingTime', { minutes: post.reading_minutes })}</span>
                      <i />
                      <small className={'access ' + (published ? 'published' : '')}>
                        {published ? (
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
                        {post.has_changes && ' · ' + t('posts.privateChanges')}
                      </small>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        )}
        {list.hasNextPage && (
          <button className="morePosts" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
            {t('common.more')}
          </button>
        )}
      </section>
    </main>
  )
}
