import { Menu } from 'lucide-react'
import { createContext, useContext, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export interface StudioFrame {
  menuBeside: boolean
  openSidebar: () => void
  openSearch: () => void
}

export const StudioFrameContext = createContext<StudioFrame>({
  menuBeside: false,
  openSidebar: () => {},
  openSearch: () => {},
})

export function TopBar({ children, always = false }: { children: ReactNode; always?: boolean }) {
  const { t } = useTranslation()
  const { menuBeside, openSidebar } = useContext(StudioFrameContext)
  if (menuBeside && !always) return null
  return (
    <header className="bar">
      {!menuBeside && (
        <button className="round" aria-label={t('admin.openSidebar')} data-open-sidebar="" onClick={openSidebar}>
          <Menu />
        </button>
      )}
      {children}
    </header>
  )
}
