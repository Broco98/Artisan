import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { useMediaQuery } from '@/shared/lib/use-media-query'
import type { useReading } from '../model/use-reading'
import { ReaderBar } from './reader-bar'
import './reader.css'

export function ReaderView({ shown, seen, pages, atPost, frame, loaded, setWordsPlace, reader }: ReturnType<typeof useReading>) {
  const { t } = useTranslation()
  const wide = useMediaQuery('(min-width: 960px)')
  const [phoneWanted, setPhoneWanted] = useState(false)
  const asPhone = wide && phoneWanted
  if (pages.length === 0) return null
  return (
    <div
      className="reader-view"
      data-waiting={!shown || undefined}
      {...(shown && { role: 'dialog', 'aria-modal': true, 'aria-label': t('reader.open') })}
    >
      <ReaderBar
        address={seen?.address}
        atPost={atPost}
        setWordsPlace={setWordsPlace}
        phone={wide ? { on: asPhone, flip: () => setPhoneWanted(!asPhone) } : undefined}
        close={reader.close}
      />
      <div className="reader-frames" data-phone={asPhone || undefined}>
        {pages.map((page) => (
          <iframe
            key={page.key}
            ref={page.key === seen?.key ? frame : undefined}
            className="reader-frame"
            title={t('reader.blog')}
            data-waiting={page.key !== seen?.key || undefined}
            src={page.path}
            srcDoc={page.html}
            onLoad={(event) => loaded(page, event.currentTarget)}
          />
        ))}
      </div>
    </div>
  )
}
