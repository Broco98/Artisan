import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Globe, PenLine, Smartphone } from 'lucide-react'
import { useContext, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { meQuery } from '@/entities/owner'
import { StudioFrameContext, TopBar } from '@/shared/ui/top-bar'
import { isView, useReader } from '../model/reader'
import './reader.css'

const TURN_SHORTCUT = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ .' : 'Ctrl .'

export function LensBar({ here, children, small = false }: { here?: ReactNode; children?: ReactNode; small?: boolean }) {
  const { t } = useTranslation()
  const { menuBeside } = useContext(StudioFrameContext)
  const { on, shown, sight, onPhone, turn, setOnPhone } = useReader()
  return (
    <TopBar always>
      <div className="bar-start">{shown ? <BlogAddress /> : here}</div>
      <div className="lens" role="group" aria-label={t('reader.lens')} data-small={small || undefined}>
        {[
          { reader: false, name: t('reader.mine'), Icon: PenLine },
          { reader: true, name: t('reader.reader'), Icon: Globe },
        ].map(({ reader, name, Icon }) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            aria-pressed={on === reader}
            title={on === reader ? undefined : `${name} ${TURN_SHORTCUT}`}
            disabled={!on && sight === null}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => on !== reader && turn(reader)}
          >
            <Icon />
            <span>{name}</span>
          </button>
        ))}
      </div>
      <div className="bar-end">
        {shown && menuBeside && (
          <button
            type="button"
            className="round"
            aria-label={t('reader.phone')}
            title={t('reader.phone')}
            aria-pressed={onPhone}
            onClick={() => setOnPhone(!onPhone)}
          >
            <Smartphone />
          </button>
        )}
        {children}
      </div>
    </TopBar>
  )
}

function BlogAddress() {
  const { t } = useTranslation()
  const { sight } = useReader()
  const { data: me } = useQuery(meQuery)
  if (!me || !isView(sight) || !sight.path) return null
  const address = me.public_url + sight.path.split('?')[0]
  return (
    <a className="blog-address" href={address} target="_blank" rel="noopener" title={t('postEdit.publish.view')}>
      <span className="name">{address.replace(/^https?:\/\//, '')}</span>
      <ArrowUpRight />
    </a>
  )
}
