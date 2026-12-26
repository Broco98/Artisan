import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Outlet, useLocation, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { logOut, useSessionEnded } from '@/entities/owner'
import { postQuery } from '@/entities/post'
import { SaveBeforeLogout } from '@/features/autosave'
import { LogInAgainDialog } from '@/features/log-in'
import { useMediaQuery } from '@/shared/lib/use-media-query'
import { StudioFrameContext } from '@/shared/ui/top-bar'
import { PostSearch } from './post-search'
import { Sidebar } from './sidebar'

function useCategoryOfOpenPost(): string | undefined {
  const { postId } = useParams({ strict: false })
  const { data: post } = useQuery({ ...postQuery(postId ?? ''), enabled: false })
  if (!postId || !post) return undefined
  return post.category_id ?? 'none'
}

export function OwnerLayout() {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const { category } = useSearch({ from: '/owner' })
  const holding = useCategoryOfOpenPost()
  const sessionEnded = useSessionEnded()
  const wide = useMediaQuery('(min-width: 960px)')
  const [besideOpen, setBesideOpen] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const open = wide ? besideOpen : drawerOpen
  const saveBeforeLogout = useRef<(() => Promise<boolean>) | null>(null)
  const logout = useMutation({
    mutationFn: async () => {
      if (saveBeforeLogout.current && !(await saveBeforeLogout.current())) return false
      await logOut()
      return true
    },
    onSuccess: async (loggedOut) => {
      if (!loggedOut) {
        setDrawerOpen(false)
        return
      }
      await navigate({ to: '/login' })
      cache.clear()
    },
  })
  function showSidebar(shown: boolean) {
    flushSync(() => (wide ? setBesideOpen(shown) : setDrawerOpen(shown)))
    document
      .querySelector<HTMLElement>(shown ? '[data-close-sidebar]' : '[data-open-sidebar]')
      ?.focus({ preventScroll: true })
  }
  const showSidebarNow = useRef(showSidebar)
  useEffect(() => {
    showSidebarNow.current = showSidebar
  })
  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (!document.querySelector('[role="alertdialog"], [role="dialog"]')) setSearching(true)
      }
      if (event.key === 'Escape' && !event.defaultPrevented && drawerOpen) showSidebarNow.current(false)
    }
    window.addEventListener('keydown', keyDown)
    return () => window.removeEventListener('keydown', keyDown)
  }, [drawerOpen])
  useEffect(() => setDrawerOpen(false), [wide])
  useEffect(() => {
    setDrawerOpen(false)
    setSearching(false)
  }, [location.href])
  const frame = useMemo(
    () => ({
      sidebarBeside: wide && besideOpen,
      openSidebar: () => showSidebarNow.current(true),
      openSearch: () => setSearching(true),
    }),
    [wide, besideOpen],
  )
  return (
    <div className="shell" data-side={open ? 'open' : 'closed'} inert={logout.isPending}>
      {open && (
        <div
          className="contents"
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest('a')) setDrawerOpen(false)
          }}
        >
          <Sidebar
            atList={location.pathname.endsWith('/posts')}
            category={category}
            holding={holding}
            close={() => showSidebar(false)}
            openSearch={() => {
              setDrawerOpen(false)
              setSearching(true)
            }}
            logOut={() => logout.mutate()}
          />
        </div>
      )}
      {drawerOpen && (
        <button className="veil" tabIndex={-1} aria-label={t('admin.closeBackdrop')} onClick={() => showSidebar(false)} />
      )}
      <div className="main" inert={drawerOpen}>
        <StudioFrameContext value={frame}>
          <SaveBeforeLogout.Provider value={saveBeforeLogout}>
            <Outlet />
          </SaveBeforeLogout.Provider>
        </StudioFrameContext>
      </div>
      <LogInAgainDialog open={sessionEnded} />
      {searching && <PostSearch close={() => setSearching(false)} />}
    </div>
  )
}
