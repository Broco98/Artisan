import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowUpRight,
  Ellipsis,
  Inbox,
  LogOut,
  Moon,
  PanelLeft,
  PenLine,
  Rows3,
  Search,
  Settings2,
  Sun,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery } from '@/entities/category'
import { meQuery } from '@/entities/owner'
import { CategoryTree } from '@/features/manage-categories'
import { NewPost } from '@/features/new-post'
import { useTheme } from '@/shared/lib/theme'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/shared/ui/menu'

const SEARCH_SHORTCUT = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ K' : 'Ctrl K'
const UNCATEGORIZED = 'none'

interface SidebarProps {
  atList: boolean
  category?: string
  holding?: string
  close: () => void
  openSearch: () => void
  logOut: () => void
}

export function Sidebar({ atList, category, holding, close, openSearch, logOut }: SidebarProps) {
  const { t } = useTranslation()
  const { data: tree } = useQuery(categoriesQuery)
  function shelf(id: string | undefined, name: string, Icon: LucideIcon, count?: number) {
    return (
      <Link
        to="/posts"
        search={(now) => ({ ...now, category: id })}
        className="side-row"
        activeOptions={{ exact: true }}
        data-holds={(id !== undefined && holding === id) || undefined}
      >
        <Icon />
        <span className="name">{name}</span>
        <span className="count">{count}</span>
      </Link>
    )
  }
  const chosen = category === UNCATEGORIZED ? undefined : category
  return (
    <aside className="side" aria-label={t('admin.sidebar')}>
      <div className="side-head">
        <Link
          to="/posts"
          search={(now) => ({ ...now, category: undefined })}
          className="who"
          activeOptions={{ exact: true }}
        >
          <span className="mark" aria-hidden="true">
            <PenLine />
          </span>
          <b>{t('app.name')}</b>
        </Link>
        <button className="round" aria-label={t('admin.closeSidebar')} data-close-sidebar="" onClick={close}>
          <PanelLeft />
        </button>
      </div>
      <div className="side-top">
        <NewPost category={category} className="side-row write">
          <PenLine />
          <span className="name">{t('posts.new')}</span>
        </NewPost>
        <button className="side-row" onMouseDown={(event) => event.preventDefault()} onClick={openSearch}>
          <Search />
          <span className="name">{t('posts.search.title')}</span>
          <kbd>{SEARCH_SHORTCUT}</kbd>
        </button>
      </div>
      <div className="side-scroll">
        {shelf(undefined, t('posts.title'), Rows3, tree?.total)}
        {shelf(UNCATEGORIZED, t('postEdit.category.none'), Inbox, tree?.uncategorized)}
        <CategoryTree active={atList ? chosen : undefined} holding={holding === UNCATEGORIZED ? undefined : holding} />
      </div>
      <div className="side-foot">
        <AccountMenu logOut={logOut} />
      </div>
    </aside>
  )
}

function AccountMenu({ logOut }: { logOut: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { theme, flip } = useTheme()
  const { data: me } = useQuery(meQuery)
  const [initial = ''] = me?.blog_name ?? ''
  return (
    <Menu>
      <MenuTrigger className="who" aria-label={t('admin.account', { name: me?.blog_name ?? '' })}>
        <span className="mark" aria-hidden="true">
          {initial.toUpperCase()}
        </span>
        <b className="name">{me?.blog_name}</b>
        <Ellipsis />
      </MenuTrigger>
      <MenuContent side="top" align="start" className="min-w-(--radix-dropdown-menu-trigger-width)">
        <MenuItem asChild>
          <a href={me?.public_url} target="_blank" rel="noopener">
            <ArrowUpRight />
            {t('admin.myBlog')}
          </a>
        </MenuItem>
        <MenuItem onSelect={() => void navigate({ to: '/settings', search: true })}>
          <Settings2 />
          {t('admin.settings')}
        </MenuItem>
        <MenuItem
          onSelect={(event) => {
            event.preventDefault()
            flip()
          }}
        >
          {theme === 'dark' ? <Sun /> : <Moon />}
          {t(theme === 'dark' ? 'admin.lightTheme' : 'admin.darkTheme')}
        </MenuItem>
        <MenuItem onSelect={logOut}>
          <LogOut />
          {t('admin.logout')}
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}
