import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, categoryPath, flattenCategories } from '@/entities/category'
import { PostAccess, accessOf, postsQuery } from '@/entities/post'
import { errorMessage } from '@/shared/lib/error-message'
import { formatListDate } from '@/shared/lib/format'
import { DialogCloseButton } from '@/shared/ui/dialog'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import './post-search.css'

const TYPING_PAUSE_MS = 150
const RECENT_POSTS = 6

export function PostSearch({ close }: { close: () => void }) {
  const { t } = useTranslation()
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const navigate = useNavigate()
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), TYPING_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [input])
  const list = useInfiniteQuery({ ...postsQuery({ q: query }), placeholderData: keepPreviousData })
  const paths = flattenCategories(useQuery(categoriesQuery).data?.categories ?? [])
  const found = list.data?.pages[0]
  const results = (query ? found?.posts : found?.posts.slice(0, RECENT_POSTS)) ?? []
  const total = found ? found.public_total + found.private_total : 0
  const words = query.split(/\s+/).filter(Boolean)
  const upToDate = query === input.trim() && !list.isPlaceholderData

  function open(postId: string) {
    close()
    void navigate({ to: '/posts/$postId', params: { postId }, search: true })
  }

  function choose(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter' && results[selected] && upToDate) open(results[selected].id)
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const next = Math.max(0, Math.min(results.length - 1, selected + (event.key === 'ArrowUp' ? -1 : 1)))
    setSelected(next)
    document.getElementById(resultId(next))?.scrollIntoView({ block: 'nearest' })
  }

  const summary = !query
    ? t('posts.search.recent')
    : total > results.length
      ? t('posts.search.first', { total, count: results.length })
      : t('posts.search.count', { count: total })

  return (
    <StudioDialog title={t('posts.search.title')} close={close} hideHead className="search">
      <div className="search-line">
        <Search />
        <input
          type="text"
          role="combobox"
          aria-label={t('posts.search.label')}
          aria-expanded={results.length > 0}
          aria-controls="search-results"
          aria-autocomplete="list"
          aria-activedescendant={results.length > 0 ? resultId(selected) : undefined}
          autoComplete="off"
          enterKeyHint="go"
          autoFocus
          placeholder={t('posts.search.placeholder')}
          value={input}
          onChange={(event) => {
            setInput(event.target.value)
            setSelected(0)
          }}
          onKeyDown={choose}
        />
        <DialogCloseButton />
      </div>
      {results.length > 0 && <p className="search-summary">{summary}</p>}
      {list.isError ? (
        <p role="alert" className="search-nothing">
          {errorMessage(list.error)}
        </p>
      ) : list.isPending ? (
        <p className="search-nothing">{t('posts.search.searching')}</p>
      ) : (
        results.length === 0 && (
          <p className="search-nothing">{query ? t('posts.search.noMatch', { query }) : t('posts.empty')}</p>
        )
      )}
      <div className="search-results" role="listbox" id="search-results" aria-label={t('posts.search.results')}>
        {results.map((post, index) => {
          const access = accessOf(post)
          return (
            <button
              id={resultId(index)}
              role="option"
              aria-selected={index === selected}
              tabIndex={-1}
              key={post.id}
              onClick={() => open(post.id)}
            >
              <b>
                {post.title.trim() ? (
                  <Highlighted text={post.title} words={words} />
                ) : (
                  <span className="untitled">{t('posts.untitled')}</span>
                )}
              </b>
              <span className="excerpt">
                <Highlighted text={post.excerpt} words={words} />
              </span>
              <span className="about">
                {access !== 'private' && <PostAccess access={access} />}
                <span className="name">
                  <Highlighted
                    text={categoryPath(paths, post.category_id) ?? t('postEdit.category.none')}
                    words={words}
                  />
                </span>
                <time dateTime={post.created_at}>{formatListDate(post.created_at)}</time>
              </span>
            </button>
          )
        })}
      </div>
    </StudioDialog>
  )
}

const resultId = (index: number) => 'search-result-' + index

function Highlighted({ text, words }: { text: string; words: string[] }) {
  if (words.length === 0) return text
  const anyWord = new RegExp(`(${words.map(escapeForRegExp).join('|')})`, 'gi')
  return text.split(anyWord).map((part, index) => (index % 2 === 1 ? <mark key={index}>{part}</mark> : part))
}

function escapeForRegExp(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
