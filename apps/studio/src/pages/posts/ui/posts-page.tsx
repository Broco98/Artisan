import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowDownWideNarrow, ArrowUpWideNarrow, FileText, LayoutGrid, PenLine, Rows3, Search } from 'lucide-react'
import { useContext, useLayoutEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, flattenCategories } from '@/entities/category'
import { PostAccess, accessOf, postsQuery } from '@/entities/post'
import { NewPost } from '@/features/new-post'
import type { PostSummary } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { Button, buttonVariants } from '@/shared/ui/button'
import { Choices } from '@/shared/ui/choices'
import { StudioFrameContext, TopBar } from '@/shared/ui/top-bar'
import './posts.css'
import { inYears, type DatedPost } from '../model/years'

const positions = new Map<string, number>()
const POSTS_AT_ONCE = 20

function useRememberedScroll(key: string, ready: boolean) {
  useLayoutEffect(() => {
    if (!ready) return
    window.scrollTo(0, positions.get(key) ?? 0)
    const remember = () => positions.set(key, window.scrollY)
    window.addEventListener('scroll', remember, { passive: true })
    return () => window.removeEventListener('scroll', remember)
  }, [key, ready])
}

export function PostsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { openSearch } = useContext(StudioFrameContext)
  const search = useSearch({ from: '/owner' })
  const { grid, oldest, category } = search
  const tree = useQuery(categoriesQuery)
  const rows = flattenCategories(tree.data?.categories ?? [])
  const selected = rows.find((item) => item.category.id === category)?.category
  const parent = rows.find((item) => item.category.id === selected?.parent_id)?.category
  const name = category === 'none' ? t('postEdit.category.none') : (selected?.name ?? t('posts.title'))
  const list = useInfiniteQuery(postsQuery({ category, oldest }))
  const posts = list.data?.pages.flatMap((page) => page.posts) ?? []
  const total = list.data?.pages[0].total ?? 0
  const left = total - posts.length
  const showsCategory = !category || !!selected?.children.length
  const categoryName = (post: PostSummary) =>
    showsCategory
      ? (rows.find((item) => item.category.id === post.category_id)?.category.name ?? t('postEdit.category.none'))
      : undefined
  useRememberedScroll(JSON.stringify(search), !list.isPending)
  const newPost = (
    <NewPost category={category} className={buttonVariants()}>
      <PenLine />
      {t('posts.new')}
    </NewPost>
  )
  return (
    <>
      <TopBar>
        <span className="bar-name">{t('app.name')}</span>
        <button className="round" aria-label={t('posts.search.title')} onClick={openSearch}>
          <Search />
        </button>
      </TopBar>
      <main className="page posts">
        {parent && (
          <p className="posts-above">
            <Link to="/posts" search={(now) => ({ ...now, category: parent.id })} className="name">
              {parent.name}
            </Link>
          </p>
        )}
        <header className="posts-head">
          <h1>
            <span className="name">{name}</span>
            <span className="count">{list.isSuccess && total}</span>
          </h1>
          {posts.length > 0 && (
            <>
              <div className="posts-tools">
                <Button
                  variant="ghost"
                  size="sm"
                  className="posts-sort"
                  onClick={() =>
                    navigate({ to: '/posts', search: { ...search, oldest: !oldest || undefined }, replace: true })
                  }
                >
                  {oldest ? <ArrowUpWideNarrow /> : <ArrowDownWideNarrow />}
                  {oldest ? t('posts.oldest') : t('posts.newest')}
                </Button>
                <Choices
                  label={t('posts.view')}
                  chosen={!!grid}
                  choose={(value) =>
                    navigate({ to: '/posts', search: { ...search, grid: value || undefined }, replace: true })
                  }
                  choices={[
                    { value: false, name: t('posts.list'), icon: <Rows3 /> },
                    { value: true, name: t('posts.grid'), icon: <LayoutGrid /> },
                  ]}
                />
              </div>
              {newPost}
            </>
          )}
        </header>
        {list.isPending ? (
          <p className="posts-nothing">{t('common.loading')}</p>
        ) : list.isError ? (
          <div role="alert" className="posts-nothing">
            <p>{errorMessage(list.error)}</p>
            <Button variant="outline" onClick={() => list.refetch()}>
              {t('common.retry')}
            </Button>
          </div>
        ) : posts.length === 0 ? (
          <div className="posts-nothing">
            <p>{t('posts.empty')}</p>
            {newPost}
          </div>
        ) : (
          inYears(posts).map((group) => (
            <section className={'year ' + (grid ? 'in-cards' : '')} key={group.year}>
              <h2>
                {group.year}
                <span className="unit">{t('posts.yearUnit')}</span>
              </h2>
              <ul className={grid ? 'cards' : 'rows'}>
                {group.posts.map((dated) =>
                  grid ? (
                    <Card key={dated.post.id} {...dated} category={categoryName(dated.post)} />
                  ) : (
                    <Row key={dated.post.id} {...dated} category={categoryName(dated.post)} />
                  ),
                )}
              </ul>
            </section>
          ))
        )}
        {list.hasNextPage && (
          <Button
            variant="outline"
            className="mt-4 h-11 w-full"
            disabled={list.isFetchingNextPage}
            onClick={() => list.fetchNextPage()}
          >
            {t('posts.more', { count: Math.min(left, POSTS_AT_ONCE) })}
            <span className="count">{t('posts.left', { count: left })}</span>
          </Button>
        )}
      </main>
    </>
  )
}

function Title({ title }: { title: string }) {
  const { t } = useTranslation()
  return title.trim() ? title : <span className="untitled">{t('posts.untitled')}</span>
}

function Row({ post, month, day, startsMonth, startsDay, category }: DatedPost & { category?: string }) {
  const { t } = useTranslation()
  const access = accessOf(post)
  return (
    <li className={startsMonth ? 'starts-month' : undefined}>
      <Link to="/posts/$postId" params={{ postId: post.id }} search={true}>
        <time dateTime={post.created_at}>
          <span className={startsMonth ? undefined : 'same'}>{t('posts.month', { month })}</span>{' '}
          <span className={startsDay ? undefined : 'same'}>{t('posts.day', { day })}</span>
        </time>
        <span className="what">
          <h3>
            <Title title={post.title} />
          </h3>
          {access !== 'public' && <PostAccess access={access} />}
          <span className="excerpt">{post.excerpt}</span>
        </span>
        {category && <span className="where">{category}</span>}
      </Link>
    </li>
  )
}

function Card({ post, month, day, category }: DatedPost & { category?: string }) {
  const { t } = useTranslation()
  const access = accessOf(post)
  return (
    <li>
      <Link to="/posts/$postId" params={{ postId: post.id }} search={true}>
        <span className="front">
          {post.cover ? (
            <img src={post.cover} alt="" loading="lazy" />
          ) : post.excerpt ? (
            <span className="glimpse">{post.excerpt}</span>
          ) : (
            <FileText />
          )}
        </span>
        <h3>
          <Title title={post.title} />
        </h3>
        <span className="about">
          {category && <span className="name">{category}</span>}
          <time dateTime={post.created_at}>
            {t('posts.month', { month })} {t('posts.day', { day })}
          </time>
        </span>
        {access !== 'public' && <PostAccess access={access} />}
      </Link>
    </li>
  )
}
