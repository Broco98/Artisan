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
import { categoriesQuery, flattenCategories } from '@/entities/category'
import { postsQuery } from '@/entities/post'
import { NewPost } from '@/features/new-post'
import { errorMessage } from '@/shared/lib/error-message'

const positions = new Map<string, number>()

export function PostsPage() {
  const navigate = useNavigate()
  const search = useSearch({ from: '/owner' })
  const { grid, oldest, category } = search
  const tree = useQuery(categoriesQuery)
  const rows = flattenCategories(tree.data?.categories ?? [])
  const selected = rows.find((item) => item.category.id === category)
  const title = category === 'none' ? '미분류' : (selected?.category.name ?? '전체 글')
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
              {oldest ? '오래된순' : '최신순'}
            </button>
            <div className="views">
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  aria-label={value ? '격자로 보기' : '목록 보기'}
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
            글쓰기
          </NewPost>
        </header>
        {list.isPending ? (
          <p className="empty">불러오는 중…</p>
        ) : list.isError ? (
          <div role="alert">
            {errorMessage(list.error)}
            <button onClick={() => list.refetch()}>다시 시도</button>
          </div>
        ) : !posts.length ? (
          <div className="empty">
            <BookOpen />
            <p>아직 이곳에 쓴 글이 없어요.</p>
            <NewPost category={category} className="primary">
              <SquarePen />첫 글 쓰기
            </NewPost>
          </div>
        ) : (
          <div className={grid ? 'publicList' : 'postRows'}>
            {posts.map((post) => {
              const name = post.title.trim() || '제목 없는 글'
              const path = rows.find((r) => r.category.id === post.category_id)?.path.join(' › ') ?? '미분류'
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
                      <span>{new Date(post.created_at).toLocaleDateString('ko-KR')}</span>
                      <i />
                      <span className="duration">{post.reading_minutes}분 읽기</span>
                      <i />
                      <small className={'access ' + (published ? 'published' : '')}>
                        {published ? (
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
                        {post.has_changes && ' · 고친 내용은 나만 보기'}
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
            더 보기
          </button>
        )}
      </section>
    </main>
  )
}
