import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import { FileText, Search } from 'lucide-react'
import { categoriesQuery, flattenCategories } from '@/entities/category'
import { postsQuery } from '@/entities/post'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import { errorMessage } from '@/shared/lib/error-message'

export function PostSearch({ close }: { close: () => void }) {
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
    <StudioDialog title="내 글 검색" close={close}>
      <div className="search">
        <Search />
        <input
          aria-label="검색어"
          autoFocus
          placeholder="제목, 본문, 카테고리 검색"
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
          <p>찾는 중…</p>
        ) : (
          !results.length && <p>일치하는 글이 없어요.</p>
        )}
        {results.map((post, index) => (
          <button
            id={'search-result-' + index}
            className={'result ' + (index === selected ? 'active' : '')}
            key={post.id}
            onClick={() => open(post.id)}
          >
            <FileText />
            {post.title || '제목 없는 글'}
            <small>{paths.find((item) => item.category.id === post.category_id)?.path.join(' › ') ?? '미분류'}</small>
          </button>
        ))}
        {list.hasNextPage && <button onClick={() => list.fetchNextPage()}>더 보기</button>}
      </div>
    </StudioDialog>
  )
}
