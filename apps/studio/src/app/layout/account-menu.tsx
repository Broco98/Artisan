import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ArrowRight, LogOut, Moon, Settings2, Sun } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { BlogMark, meQuery } from '@/entities/owner'
import { rememberFocus } from '@/shared/lib/remember-focus'
import { useTheme } from '@/shared/lib/theme'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/shared/ui/menu'

export function AccountMenu({
  seeBlog,
  logOut,
  small = false,
}: {
  seeBlog: () => void
  logOut: () => void
  small?: boolean
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { theme, flip } = useTheme()
  const { data: me } = useQuery(meQuery)
  const restoreFocus = useRef<(() => void) | undefined>(undefined)
  const blogChosen = useRef(false)
  return (
    <Menu
      onOpenChange={(open) => {
        if (open) restoreFocus.current = rememberFocus()
      }}
    >
      <MenuTrigger className="who" aria-label={t('admin.account', { name: me?.blog_name ?? '' })}>
        <BlogMark name={me?.blog_name ?? ''} picture={me?.blog_picture ?? null} />
        {!small && <b className="name">{me?.blog_name}</b>}
      </MenuTrigger>
      <MenuContent
        side={small ? 'right' : 'top'}
        align={small ? 'end' : 'start'}
        className={small ? '' : 'min-w-(--radix-dropdown-menu-trigger-width)'}
        onCloseAutoFocus={(event) => {
          if (!blogChosen.current) return
          blogChosen.current = false
          event.preventDefault()
          restoreFocus.current?.()
          seeBlog()
        }}
      >
        <MenuItem onSelect={() => (blogChosen.current = true)}>
          <ArrowRight />
          {t('reader.openBlog')}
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
