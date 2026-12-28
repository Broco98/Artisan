import { createLink } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import './page-path.css'

export function PagePath({ here, children }: { here?: string; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <nav className="path" aria-label={t('common.path')}>
      <ol>
        {children}
        {here !== undefined && (
          <li>
            <span aria-current="page">
              <span className="name">{here}</span>
            </span>
          </li>
        )}
      </ol>
    </nav>
  )
}

export const PathLink = createLink(({ children, ...props }: ComponentProps<'a'>) => (
  <li>
    <a {...props}>
      <ArrowLeft />
      <span className="name">{children}</span>
    </a>
  </li>
))
