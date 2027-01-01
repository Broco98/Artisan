import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '@/shared/lib/error-message'
import { Button } from '@/shared/ui/button'
import { StudioBar } from '@/widgets/studio-bar'
import { trashQuery } from '../api/trash'
import { EmptyTrash } from './empty-trash'
import { TrashRow } from './trash-row'
import './trash.css'

export function TrashPage() {
  const { t } = useTranslation()
  const trash = useQuery(trashQuery)
  const [openId, setOpenId] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const count = trash.data?.items.length ?? 0
  return (
    <>
      <StudioBar forReader={false} />
      <main className="page trash">
        <div className="trash-head">
          <h1 ref={heading} tabIndex={-1} className="page-title">
            {t('trash.title')}
          </h1>
          {count > 0 && <EmptyTrash count={count} focusOutside={() => heading.current?.focus()} />}
        </div>
        {trash.isPending ? (
          <p className="trash-lead">{t('common.loading')}</p>
        ) : trash.isLoadingError ? (
          <div role="alert" className="trash-unread">
            <p>{errorMessage(trash.error)}</p>
            <Button variant="outline" onClick={() => trash.refetch()}>
              {t('common.retry')}
            </Button>
          </div>
        ) : trash.data.items.length === 0 ? (
          <div className="trash-empty">
            <h2>{t('trash.empty')}</h2>
            <p>{t('trash.emptyHelp')}</p>
            <Button variant="outline" asChild>
              <Link to="/posts">{t('trash.toPosts')}</Link>
            </Button>
          </div>
        ) : (
          <>
            <p className="trash-lead">{t('trash.lead')}</p>
            <ul className="trash-rows">
              {trash.data.items.map((item) => (
                <TrashRow
                  key={item.id}
                  item={item}
                  open={item.id === openId}
                  flip={() => setOpenId(item.id === openId ? null : item.id)}
                  focusOutside={() => heading.current?.focus()}
                />
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  )
}
