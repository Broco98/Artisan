import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Eye, Files, House, Inbox, PanelLeft, PenLine, Rows3, Search, Trash2, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery } from '@/entities/category'
import { CategoryTree } from '@/features/manage-categories'
import { NewPost } from '@/features/new-post'
import { AccountMenu } from './account-menu'
import { FOLD_SHORTCUT } from './fold-shortcut'
import { UNCATEGORIZED, type MenuProps } from './menu-props'

const SEARCH_SHORTCUT = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ K' : 'Ctrl K'

export function Sidebar({
  atList,
  category,
  holding,
  flip,
  openSearch,
  editCategories,
  seeBlog,
  logOut,
}: MenuProps & { atList: boolean }) {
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
        <button
          className="round"
          aria-label={t('admin.closeSidebar')}
          title={`${t('admin.closeSidebar')} (${FOLD_SHORTCUT})`}
          data-close-sidebar=""
          onClick={flip}
        >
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
      <div className="side-scroll" data-drag-scroll="">
        <Link to="/home" search={(now) => ({ ...now, category: undefined })} className="side-row">
          <House />
          <span className="name">{t('home.title')}</span>
        </Link>
        <Link
          to="/memory"
          search={(now) => ({ ...now, category: undefined })}
          className="side-row"
        >
          <Files />
          <span className="name">{t('memory.title')}</span>
        </Link>
        {shelf(undefined, t('posts.title'), Rows3, tree?.total)}
        {shelf(UNCATEGORIZED, t('postEdit.category.none'), Inbox, tree?.uncategorized)}
        <CategoryTree
          active={atList ? chosen : undefined}
          holding={holding === UNCATEGORIZED ? undefined : holding}
          editAll={editCategories}
        />
      </div>
      <div className="side-foot">
        <Link to="/trash" search={(now) => ({ ...now, category: undefined })} className="side-row">
          <Trash2 />
          <span className="name">{t('trash.title')}</span>
        </Link>
        <button className="side-row" onMouseDown={(event) => event.preventDefault()} onClick={seeBlog}>
          <Eye />
          <span className="name">{t('reader.openBlog')}</span>
        </button>
        <AccountMenu logOut={logOut} />
      </div>
    </aside>
  )
}
