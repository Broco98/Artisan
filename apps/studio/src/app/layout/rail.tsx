import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Eye, Files, Folder, House, Inbox, PanelLeft, PenLine, Rows3, Search, Trash2, type LucideIcon } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, flattenCategories } from '@/entities/category'
import { CategoryTree } from '@/features/manage-categories'
import { NewPost } from '@/features/new-post'
import { FOLD_SHORTCUT } from './fold-shortcut'
import { AccountMenu } from './account-menu'
import { UNCATEGORIZED, type MenuProps } from './menu-props'

export function Rail({ atList, category, holding, flip, openSearch, editCategories, seeBlog, logOut }: MenuProps & { atList: boolean }) {
  const { t } = useTranslation()
  const { data: tree } = useQuery(categoriesQuery)
  const rows = flattenCategories(tree?.categories ?? [])
  const [browsing, setBrowsing] = useState(false)
  const here = category ?? holding
  function shelf(id: string | undefined, name: string, Icon: LucideIcon) {
    return (
      <Link
        to="/posts"
        search={(now) => ({ ...now, category: id })}
        className="round"
        aria-label={name}
        activeOptions={{ exact: true }}
        data-holds={(id !== undefined && holding === id) || undefined}
      >
        <Icon />
      </Link>
    )
  }
  return (
    <aside className="rail" aria-label={t('admin.sidebar')}>
      <button
        className="round"
        aria-label={t('admin.openSidebar')}
        data-hint={`${t('admin.openSidebar')} ${FOLD_SHORTCUT}`}
        data-open-sidebar=""
        onClick={flip}
      >
        <PanelLeft />
      </button>
      <NewPost category={category} className="round write" label={t('posts.new')}>
        <PenLine />
      </NewPost>
      <button
        className="round"
        aria-label={t('posts.search.title')}
        onMouseDown={(event) => event.preventDefault()}
        onClick={openSearch}
      >
        <Search />
      </button>
      <hr />
      <Link
        to="/home"
        search={(now) => ({ ...now, category: undefined })}
        className="round"
        aria-label={t('home.title')}
      >
        <House />
      </Link>
      <Link
        to="/memory"
        search={(now) => ({ ...now, category: undefined })}
        className="round"
        aria-label={t('memory.title')}
      >
        <Files />
      </Link>
      {shelf(undefined, t('posts.title'), Rows3)}
      {shelf(UNCATEGORIZED, t('postEdit.category.none'), Inbox)}
      <Popover.Root open={browsing} onOpenChange={setBrowsing}>
        <Popover.Trigger
          className="round"
          aria-label={t('categories.title')}
          data-holds={rows.some((row) => row.category.id === here) || undefined}
        >
          <Folder />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            side="right"
            align="start"
            sideOffset={16}
            collisionPadding={16}
            aria-label={t('categories.title')}
            className="topics"
            data-drag-scroll=""
            onClick={(event) => {
              if (event.target instanceof Element && event.target.closest('a')) setBrowsing(false)
            }}
          >
            <CategoryTree
              active={atList && category !== UNCATEGORIZED ? category : undefined}
              holding={holding === UNCATEGORIZED ? undefined : holding}
              editAll={() => {
                setBrowsing(false)
                editCategories()
              }}
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <Link
        to="/trash"
        search={(now) => ({ ...now, category: undefined })}
        className="round at-bottom"
        aria-label={t('trash.title')}
      >
        <Trash2 />
      </Link>
      <button
        className="round"
        aria-label={t('reader.openBlog')}
        onMouseDown={(event) => event.preventDefault()}
        onClick={seeBlog}
      >
        <Eye />
      </button>
      <AccountMenu small logOut={logOut} />
    </aside>
  )
}
