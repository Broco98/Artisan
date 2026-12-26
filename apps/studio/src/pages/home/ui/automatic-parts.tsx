import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { homePreviewQuery } from '../api/blog'
import { errorMessage } from '@/shared/lib/error-message'
import { useTheme } from '@/shared/lib/theme'

export function AutomaticParts() {
  const { t } = useTranslation()
  const { theme } = useTheme()
  const home = useQuery({ ...homePreviewQuery, refetchOnMount: 'always' })
  const frame = useRef<HTMLIFrameElement>(null)
  const [content, setContent] = useState<HTMLElement | null>(null)
  const [height, setHeight] = useState(0)
  useEffect(() => {
    if (!content) return
    const observer = new ResizeObserver(() => setHeight(Math.ceil(content.getBoundingClientRect().height)))
    observer.observe(content)
    return () => observer.disconnect()
  }, [content])
  useEffect(() => {
    if (content) content.ownerDocument.documentElement.dataset.theme = theme
  }, [content, theme])
  if (home.isLoadingError)
    return (
      <p role="alert" className="home-problem">
        {errorMessage(home.error)}
      </p>
    )
  if (!home.data) return <p className="home-loading">{t('common.loading')}</p>
  return (
    <iframe
      ref={frame}
      className="automatic-parts"
      title={t('home.automaticParts')}
      srcDoc={home.data.page}
      style={{ height }}
      onLoad={() => setContent(frame.current?.contentDocument?.querySelector('main') ?? null)}
    />
  )
}
