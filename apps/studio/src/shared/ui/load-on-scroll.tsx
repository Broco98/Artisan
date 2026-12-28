import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './button'

const START_BEFORE_END = '0px 0px 600px 0px'

interface Pages {
  hasNextPage: boolean
  isFetchingNextPage: boolean
  isFetchNextPageError: boolean
  fetchNextPage: () => Promise<unknown>
}

export function LoadOnScroll({ pages }: { pages: Pages }) {
  const { t } = useTranslation()
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = pages
  const end = useRef<HTMLDivElement>(null)
  const ready = hasNextPage && !isFetchingNextPage && !isFetchNextPageError
  useEffect(() => {
    if (!ready || !end.current) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void fetchNextPage()
      },
      { rootMargin: START_BEFORE_END },
    )
    observer.observe(end.current)
    return () => observer.disconnect()
  }, [ready, fetchNextPage])
  if (!hasNextPage) return null
  return (
    <div ref={end} className="flex min-h-11 flex-wrap items-center justify-center gap-3 text-[13px] text-muted-foreground">
      <span role="status">{isFetchNextPageError ? t('common.loadMoreFailed') : isFetchingNextPage && t('common.loading')}</span>
      {isFetchNextPageError && (
        <Button variant="outline" size="sm" onClick={() => void fetchNextPage()}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  )
}
