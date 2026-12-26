import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ArrowUpRight, Ellipsis, LogOut, Moon, Settings2, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { meQuery } from '@/entities/owner'
import { useTheme } from '@/shared/lib/theme'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/shared/ui/menu'

export function AccountMenu({ logOut, small = false }: { logOut: () => void; small?: boolean }) {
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
        {!small && (
          <>
            <b className="name">{me?.blog_name}</b>
            <Ellipsis />
          </>
        )}
      </MenuTrigger>
      <MenuContent
        side={small ? 'right' : 'top'}
        align={small ? 'end' : 'start'}
        className={small ? '' : 'min-w-(--radix-dropdown-menu-trigger-width)'}
      >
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
