import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowDownWideNarrow, ArrowUpWideNarrow, FileText, LayoutGrid, List, ListChecks, ListFilter } from 'lucide-react'
import { useLayoutEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, flattenCategories } from '@/entities/category'
import { PostAccess, accessOf, postsQuery } from '@/entities/post'
import { ReaderNote, useReaderView } from '@/features/see-as-reader'
import type { PostSummary } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { formatListDate } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Choices } from '@/shared/ui/choices'
import { LoadOnScroll } from '@/shared/ui/load-on-scroll'
import { Menu, MenuContent, MenuRadios, MenuTrigger } from '@/shared/ui/menu'
import { StudioBar } from '@/widgets/studio-bar'
import { useDecide } from '../model/use-decide'
import { usePicking } from '../model/use-picking'
import { CategoryChips } from './category-chips'
import { PickedBar } from './picked-bar'
import './posts.css'

const SHOWN = ['all', 'public', 'private'] as const

const positions = new Map<string, number>()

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
  const search = useSearch({ from: '/owner' })
  const { grid, oldest, category, show } = search
  const tree = useQuery(categoriesQuery)
  const rows = flattenCategories(tree.data?.categories ?? [])
  const selected = rows.find((item) => item.category.id === category)?.category
  const parent = rows.find((item) => item.category.id === selected?.parent_id)?.category
  const name = category === 'none' ? t('postEdit.category.none') : (selected?.name ?? t('posts.title'))
  const hiddenFromReaders = category === 'none' || selected?.published === 0
  const readerList = selected && !hiddenFromReaders ? `/categories/${selected.number}` : '/posts'
  const readerPath = `${readerList}?view=${grid ? 'card' : 'list'}${oldest ? '&sort=old' : ''}`
  useReaderView(tree.isPending ? 'preparing' : { key: readerPath, path: readerPath })
  const list = useInfiniteQuery(postsQuery({ category, oldest, show }))
  const posts = list.data?.pages.flatMap((page) => page.posts) ?? []
  const { public_total = 0, private_total = 0 } = list.data?.pages[0] ?? {}
  const total = public_total + private_total
  const counts = { all: total, public: public_total, private: private_total }
  const picking = usePicking(JSON.stringify({ category, show }))
  const decide = useDecide(picking.keepOnly)
  const picked = posts.filter((post) => picking.ids.has(post.id))
  const showsCategory = !category || !!selected?.children.length
  const categoryName = (post: PostSummary) =>
    showsCategory
      ? (rows.find((item) => item.category.id === post.category_id)?.category.name ?? t('postEdit.category.none'))
      : undefined
  useRememberedScroll(JSON.stringify(search), !list.isPending)
  const pickBox = (post: PostSummary) => (
    <label className="pick-post">
      <input
        type="checkbox"
        aria-label={t('posts.pick.one', { title: post.title.trim() || t('posts.untitled') })}
        checked={picking.ids.has(post.id)}
        disabled={decide.busy}
        onChange={() => picking.flip(post.id)}
      />
    </label>
  )
  return (
    <>
      <StudioBar category={category} />
      <main className="page posts" data-picking={picking.on || undefined}>
        {selected && (
          <p className="posts-above">
            <Link to="/posts" search={(now) => ({ ...now, category: parent?.id })} className="name">
              {parent?.name ?? t('posts.title')}
            </Link>
          </p>
        )}
        <header className="posts-head">
          <h1>
            <span className="name">{name}</span>
            <span className="count">{list.isSuccess && counts[show ?? 'all']}</span>
          </h1>
          {total > 0 && (
            <div className="posts-tools">
              <Menu>
                <MenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="posts-tool" data-on={!!show} aria-label={t('posts.show.label')}>
                    <ListFilter />
                    <span className="name">{t(`posts.show.${show ?? 'none'}`)}</span>
                  </Button>
                </MenuTrigger>
                <MenuContent align="end" aria-label={t('posts.show.label')}>
                  <MenuRadios
                    chosen={show ?? 'all'}
                    choose={(value) =>
                      navigate({
                        to: '/posts',
                        search: { ...search, show: value === 'all' ? undefined : value },
                        replace: true,
                      })
                    }
                    choices={SHOWN.map((value) => ({ value, name: t(`posts.show.${value}`), count: counts[value] }))}
                  />
                </MenuContent>
              </Menu>
              <Button
                variant="ghost"
                size="sm"
                className="posts-tool pick"
                aria-label={t('posts.pick.start')}
                aria-pressed={picking.on}
                data-on={picking.on}
                onClick={picking.on ? picking.stop : picking.start}
              >
                <ListChecks />
                <span className="name">{t('posts.pick.start')}</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="posts-tool sort"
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
                  { value: false, name: t('posts.list'), icon: <List /> },
                  { value: true, name: t('posts.grid'), icon: <LayoutGrid /> },
                ]}
              />
            </div>
          )}
        </header>
        <CategoryChips category={category} show={show} />
        {list.isPending ? (
          <p className="posts-nothing">{t('common.loading')}</p>
        ) : list.isLoadingError ? (
          <div role="alert" className="posts-nothing">
            <p>{errorMessage(list.error)}</p>
            <Button variant="outline" onClick={() => list.refetch()}>
              {t('common.retry')}
            </Button>
          </div>
        ) : posts.length === 0 ? (
          <p className="posts-nothing">{t(total > 0 && show ? `posts.nothing.${show}` : 'posts.empty')}</p>
        ) : (
          <ul className={grid ? 'cards' : 'rows'}>
            {posts.map((post) =>
              grid ? (
                <Card key={post.id} post={post} category={categoryName(post)} pick={pickBox(post)} />
              ) : (
                <Row key={post.id} post={post} category={categoryName(post)} pick={pickBox(post)} />
              ),
            )}
          </ul>
        )}
        <LoadOnScroll pages={list} />
        {hiddenFromReaders && (
          <ReaderNote>
            <p>{t(category === 'none' ? 'reader.uncategorized' : 'reader.emptyCategory', { name })}</p>
          </ReaderNote>
        )}
        {picked.length > 0 && <PickedBar posts={picked} decide={decide} stop={picking.stop} />}
      </main>
    </>
  )
}

function Title({ title }: { title: string }) {
  const { t } = useTranslation()
  return title.trim() ? title : <span className="untitled">{t('posts.untitled')}</span>
}

interface ItemProps {
  post: PostSummary
  category?: string
  pick: ReactNode
}

function Row({ post, category, pick }: ItemProps) {
  const access = accessOf(post)
  return (
    <li>
      {pick}
      <Link to="/posts/$postId" params={{ postId: post.id }} search={true}>
        <span className="what">
          <h2>
            <Title title={post.title} />
          </h2>
          {access !== 'private' && <PostAccess access={access} />}
          <span className="excerpt">{post.excerpt}</span>
        </span>
        {category && <span className="where">{category}</span>}
        <time dateTime={post.created_at}>{formatListDate(post.created_at)}</time>
      </Link>
    </li>
  )
}

function Card({ post, category, pick }: ItemProps) {
  const access = accessOf(post)
  return (
    <li>
      {pick}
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
        <h2>
          <Title title={post.title} />
        </h2>
        <span className="about">
          {category && <span className="name">{category}</span>}
          <time dateTime={post.created_at}>{formatListDate(post.created_at)}</time>
        </span>
        {access !== 'private' && <PostAccess access={access} />}
      </Link>
    </li>
  )
}
