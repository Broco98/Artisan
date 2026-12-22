import { useTranslation } from 'react-i18next'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import { FileText, Search } from 'lucide-react'
import { categoriesQuery, categoryPath, flattenCategories } from '@/entities/category'
import { postsQuery } from '@/entities/post'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import { errorMessage } from '@/shared/lib/error-message'

export function PostSearch({ close }: { close: () => void }) {
  const { t } = useTranslation()
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const navigate = useNavigate()
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 150)
    return () => clearTimeout(timer)
  }, [input])
  const list = useInfiniteQuery(postsQuery({ q: query }))
  const paths = flattenCategories(useQuery(categoriesQuery).data?.categories ?? [])
  const results = list.data?.pages.flatMap((page) => page.posts) ?? []
  function open(postId: string) {
    close()
    void navigate({ to: '/posts/$postId', params: { postId }, search: true })
  }
  return (
    <StudioDialog title={t('posts.search.title')} close={close}>
      <div className="search">
        <Search />
        <input
          aria-label={t('posts.search.label')}
          autoFocus
          placeholder={t('posts.search.placeholder')}
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setSelected(0)
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Enter' && results[selected] && query === input.trim()) open(results[selected].id)
            if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
              event.preventDefault()
              const next = Math.max(0, Math.min(results.length - 1, selected + (event.key === 'ArrowUp' ? -1 : 1)))
              setSelected(next)
              document.getElementById('search-result-' + next)?.scrollIntoView({ block: 'nearest' })
            }
          }}
        />
      </div>
      <div className="results">
        {list.isError ? (
          <p role="alert">{errorMessage(list.error)}</p>
        ) : list.isPending ? (
          <p>{t('posts.search.searching')}</p>
        ) : (
          !results.length && <p>{t('posts.search.noMatch')}</p>
        )}
        {results.map((post, index) => (
          <button
            id={'search-result-' + index}
            className={'result ' + (index === selected ? 'active' : '')}
            key={post.id}
            onClick={() => open(post.id)}
          >
            <FileText />
            {post.title || t('posts.untitled')}
            <small>{categoryPath(paths, post.category_id) ?? t('postEdit.category.none')}</small>
          </button>
        ))}
        {list.hasNextPage && <button onClick={() => list.fetchNextPage()}>{t('common.more')}</button>}
      </div>
    </StudioDialog>
  )
}
