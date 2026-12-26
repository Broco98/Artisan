import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Folder, House, Inbox, PanelLeft, PenLine, Rows3, Search, Settings2, type LucideIcon } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { categoriesQuery, flattenCategories } from '@/entities/category'
import { NewPost } from '@/features/new-post'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/shared/ui/menu'
import { AccountMenu } from './account-menu'
import { UNCATEGORIZED, type MenuProps } from './menu-props'

export function Rail({ category, holding, flip, openSearch, editCategories, logOut }: MenuProps) {
  const { t } = useTranslation()
  const { data: tree } = useQuery(categoriesQuery)
  const rows = flattenCategories(tree?.categories ?? [])
  const editNext = useRef(false)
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
      <button className="round" aria-label={t('admin.openSidebar')} data-open-sidebar="" onClick={flip}>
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
      {shelf(undefined, t('posts.title'), Rows3)}
      {shelf(UNCATEGORIZED, t('postEdit.category.none'), Inbox)}
      <Menu>
        <MenuTrigger
          className="round"
          aria-label={t('categories.title')}
          data-holds={rows.some((row) => row.category.id === here) || undefined}
        >
          <Folder />
        </MenuTrigger>
        <MenuContent
          side="right"
          align="start"
          className="w-[268px]"
          onCloseAutoFocus={() => {
            if (editNext.current) editCategories()
            editNext.current = false
          }}
        >
          {rows.map((row) => (
            <MenuItem key={row.category.id} asChild>
              <Link
                to="/posts"
                search={(now) => ({ ...now, category: row.category.id })}
                className={
                  (row.path.length > 1 ? 'pl-7 text-muted-foreground ' : '') +
                  (row.category.id === here ? 'bg-(--color-selected) font-semibold text-foreground' : '')
                }
              >
                <span className="name flex-1">{row.category.name}</span>
                <span className="count">{row.category.count}</span>
              </Link>
            </MenuItem>
          ))}
          {rows.length > 0 && <MenuSeparator />}
          <MenuItem onSelect={() => (editNext.current = true)}>
            <Settings2 />
            {t('categories.edit')}
          </MenuItem>
        </MenuContent>
      </Menu>
      <AccountMenu small logOut={logOut} />
    </aside>
  )
}
