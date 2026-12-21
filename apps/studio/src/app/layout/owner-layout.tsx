import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Outlet, useNavigate, useSearch, useLocation } from '@tanstack/react-router'
import { BookOpen, Feather, Inbox, LogOut, PanelLeft, Search, Settings, SquarePen } from 'lucide-react'
import { categoriesQuery } from '@/entities/category'
import { logOut, meQuery } from '@/entities/owner'
import { CategoryTree } from '@/features/manage-categories'
import { NewPost } from '@/features/new-post'
import { PostSearch } from './post-search'
import './studio.css'

export function OwnerLayout() {
  const cache = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const search = useSearch({ from: '/owner' })
  const { data: me } = useQuery(meQuery)
  const { data: tree } = useQuery(categoriesQuery)
  const [open, setOpen] = useState(() => innerWidth > 1050)
  const [searching, setSearching] = useState(false)
  const logout = useMutation({
    mutationFn: logOut,
    onSuccess: async () => {
      cache.clear()
      await navigate({ to: '/login' })
    },
  })
  useEffect(() => {
    const screen = matchMedia('(min-width:1051px)')
    const resize = () => setOpen(screen.matches)
    const keyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (!document.querySelector('[role="alertdialog"]')) setSearching(true)
      }
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !document.querySelector('[role=dialog]') &&
        innerWidth <= 1050
      )
        setOpen(false)
    }
    screen.addEventListener('change', resize)
    window.addEventListener('keydown', keyDown)
    return () => {
      screen.removeEventListener('change', resize)
      window.removeEventListener('keydown', keyDown)
    }
  }, [])
  useEffect(() => {
    if (innerWidth <= 1050) setOpen(false)
    setSearching(false)
  }, [location.href])
  function select(category?: string) {
    if (innerWidth <= 1050) setOpen(false)
    void navigate({ to: '/posts', search: { ...search, category } })
  }
  return (
    <div className="studio workspace">
      {open && (
        <>
          <button className="shade" aria-label="배경 닫기" onClick={() => setOpen(false)} />
          <aside className="shelf">
            <div className="row space">
              <button className="brand" onClick={() => select()}>
                <Feather />
                Artisan
              </button>
              <button className="icon" aria-label="사이드바 닫기" onClick={() => setOpen(false)}>
                <PanelLeft />
              </button>
            </div>
            <button className="nav librarySearch" onClick={() => setSearching(true)}>
              <Search />내 글 검색<kbd>⌘ K</kbd>
            </button>
            <NewPost category={search.category}>
              <SquarePen />
              글쓰기
            </NewPost>
            <button className={'nav ' + (!search.category ? 'active' : '')} onClick={() => select()}>
              <BookOpen />
              전체 글<small>{tree?.total}</small>
            </button>
            <button className={'nav ' + (search.category === 'none' ? 'active' : '')} onClick={() => select('none')}>
              <Inbox />
              미분류<small>{tree?.uncategorized}</small>
            </button>
            <CategoryTree active={search.category} select={select} />
            <div className="row accountRow">
              <a className="account" href="/" target="_blank" rel="noopener">
                <span className="avatar">{me?.blog_name.slice(0, 1)}</span>
                <span>
                  {me?.blog_name}
                  <small>내 블로그 ↗</small>
                </span>
              </a>
              <button className="icon" aria-label="설정" onClick={() => navigate({ to: '/settings' })}>
                <Settings />
              </button>
              <button className="icon" aria-label="로그아웃" onClick={() => logout.mutate()}>
                <LogOut />
              </button>
            </div>
          </aside>
        </>
      )}
      <div className={'stage ' + (open ? '' : 'closed')}>
        {!open && (
          <button className="icon expand" aria-label="사이드바 열기" onClick={() => setOpen(true)}>
            <PanelLeft />
          </button>
        )}
        <Outlet />
      </div>
      {searching && <PostSearch close={() => setSearching(false)} />}
    </div>
  )
}
