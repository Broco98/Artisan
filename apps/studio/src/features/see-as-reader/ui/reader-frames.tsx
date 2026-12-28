import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import type { useReading } from '../model/use-reading'
import './reader.css'

export function ReaderFrames({ reader, frames, showing, loaded }: ReturnType<typeof useReading>) {
  const { t } = useTranslation()
  const { shown, onPhone } = reader
  const top = frames.find((frame) => frame.loaded)?.view.key
  useEffect(() => {
    const page = showing.current?.contentDocument?.documentElement
    if (!page) return
    if (onPhone) delete page.dataset.studio
    else page.dataset.studio = 'whole'
  }, [onPhone, showing, top])
  useEffect(() => {
    const holder = document.activeElement
    const hidden = holder?.closest('.main') && !holder.closest('.bar')
    if (shown && (holder === document.body || hidden)) showing.current?.focus()
  }, [shown, showing, top])
  return frames.map(({ view, loaded: isLoaded }) => (
    <iframe
      key={view.key}
      ref={isLoaded ? showing : undefined}
      className="reader-frame"
      title={t('reader.frame')}
      data-reader={onPhone ? 'phone' : 'whole'}
      data-loading={!isLoaded || undefined}
      src={view.path}
      srcDoc={view.page}
      onLoad={(event) => loaded(view, event.currentTarget)}
    />
  ))
}
