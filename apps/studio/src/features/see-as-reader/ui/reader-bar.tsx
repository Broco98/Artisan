import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Smartphone, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { meQuery } from '@/entities/owner'
import { Button } from '@/shared/ui/button'
import { Words } from './reader-words'

interface ReaderBarProps {
  address?: string
  atPost: boolean
  setWordsPlace: (place: HTMLElement | null) => void
  phone?: { on: boolean; flip: () => void }
  close: () => void
}

export function ReaderBar({ address, atPost, setWordsPlace, phone, close }: ReaderBarProps) {
  const { t } = useTranslation()
  return (
    <div className="reader-bar">
      {address && <BlogAddress path={address} />}
      <div className="reader-words" ref={setWordsPlace}>
        {!atPost && <Words>{t('reader.blog')}</Words>}
      </div>
      <div className="reader-tools">
        {phone && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('reader.phone')}
            title={t('reader.phone')}
            aria-pressed={phone.on}
            onClick={phone.flip}
          >
            <Smartphone />
          </Button>
        )}
        <Button variant="ghost" size="sm" title={`${t('reader.back')} Esc`} onClick={close}>
          <X />
          {t('reader.back')}
        </Button>
      </div>
    </div>
  )
}

function BlogAddress({ path }: { path: string }) {
  const { t } = useTranslation()
  const { data: me } = useQuery(meQuery)
  if (!me) return null
  const address = me.public_url + path
  return (
    <a className="blog-address" href={address} target="_blank" rel="noopener" title={t('postEdit.publish.view')}>
      <span className="name">{address.replace(/^https?:\/\//, '').replace(/[?#].*$/, '')}</span>
      <ArrowUpRight />
    </a>
  )
}
