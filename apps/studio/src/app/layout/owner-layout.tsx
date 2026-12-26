import { useTranslation } from 'react-i18next'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Outlet, useNavigate, useSearch, useLocation } from '@tanstack/react-router'
import { BookOpen, Feather, Inbox, LogOut, PanelLeft, Search, Settings, SquarePen } from 'lucide-react'
import { categoriesQuery } from '@/entities/category'
import { logOut, meQuery, useSessionEnded } from '@/entities/owner'
import { SaveBeforeLogout } from '@/features/autosave'
import { LogInAgainDialog } from '@/features/log-in'
import { CategoryTree } from '@/features/manage-categories'
import { NewPost } from '@/features/new-post'
import { PostSearch } from './post-search'
import './studio.css'

export function OwnerLayout() {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const search = useSearch({ from: '/owner' })
  const { data: me } = useQuery(meQuery)
  const sessionEnded = useSessionEnded()
  const { data: tree } = useQuery(categoriesQuery)
  const [open, setOpen] = useState(() => innerWidth > 1050)
  const [searching, setSearching] = useState(false)
  const saveBeforeLogout = useRef<(() => Promise<boolean>) | null>(null)
  const logout = useMutation({
    mutationFn: async () => {
      if (saveBeforeLogout.current && !(await saveBeforeLogout.current())) return false
      await logOut()
      return true
    },
    onSuccess: async (loggedOut) => {
      if (!loggedOut) {
        if (innerWidth <= 1050) setOpen(false)
        return
      }
      await navigate({ to: '/login' })
      cache.clear()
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
    <div className="studio workspace" inert={logout.isPending}>
      {open && (
        <>
          <button className="shade" aria-label={t('admin.closeBackdrop')} onClick={() => setOpen(false)} />
          <aside className="shelf">
            <div className="row space">
              <button className="brand" onClick={() => select()}>
                <Feather />
                {t('app.name')}
              </button>
              <button className="icon" aria-label={t('admin.closeSidebar')} onClick={() => setOpen(false)}>
                <PanelLeft />
              </button>
            </div>
            <button
              className="nav librarySearch"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setSearching(true)}
            >
              <Search />
              {t('posts.search.title')}
              <kbd>⌘ K</kbd>
            </button>
            <NewPost category={search.category}>
              <SquarePen />
              {t('posts.new')}
            </NewPost>
            <button className={'nav ' + (!search.category ? 'active' : '')} onClick={() => select()}>
              <BookOpen />
              {t('posts.title')}
              <small>{tree?.total}</small>
            </button>
            <button className={'nav ' + (search.category === 'none' ? 'active' : '')} onClick={() => select('none')}>
              <Inbox />
              {t('postEdit.category.none')}
              <small>{tree?.uncategorized}</small>
            </button>
            <CategoryTree active={search.category} select={select} />
            <div className="row accountRow">
              <a className="account" href={me?.public_url} target="_blank" rel="noopener">
                <span className="avatar">{me?.blog_name.slice(0, 1)}</span>
                <span>
                  {me?.blog_name}
                  <small>{t('admin.myBlog')} ↗</small>
                </span>
              </a>
              <button className="icon" aria-label={t('admin.settings')} onClick={() => navigate({ to: '/settings' })}>
                <Settings />
              </button>
              <button className="icon" aria-label={t('admin.logout')} onClick={() => logout.mutate()}>
                <LogOut />
              </button>
            </div>
          </aside>
        </>
      )}
      <div className={'stage ' + (open ? '' : 'closed')}>
        {!open && (
          <button className="icon expand" aria-label={t('admin.openSidebar')} onClick={() => setOpen(true)}>
            <PanelLeft />
          </button>
        )}
        <SaveBeforeLogout.Provider value={saveBeforeLogout}>
          <Outlet />
        </SaveBeforeLogout.Provider>
      </div>
      <LogInAgainDialog open={sessionEnded} />
      {searching && <PostSearch close={() => setSearching(false)} />}
    </div>
  )
}
