import { Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { BlogSettings } from '@/shared/api'
import { Button } from '@/shared/ui/button'

const SITES = [
  {
    field: 'github_url',
    name: 'GitHub',
    example: 'https://github.com/',
    logo: 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z',
  },
  { field: 'threads_url', name: 'Threads', example: 'https://www.threads.net/@', logo: 'M6.321 6.016c-.27-.18-1.166-.802-1.166-.802.756-1.081 1.753-1.502 3.132-1.502.975 0 1.803.327 2.394.948s.928 1.509 1.005 2.644q.492.207.905.484c1.109.745 1.719 1.86 1.719 3.137 0 2.716-2.226 5.075-6.256 5.075C4.594 16 1 13.987 1 7.994 1 2.034 4.482 0 8.044 0 9.69 0 13.55.243 15 5.036l-1.36.353C12.516 1.974 10.163 1.43 8.006 1.43c-3.565 0-5.582 2.171-5.582 6.79 0 4.143 2.254 6.343 5.63 6.343 2.777 0 4.847-1.443 4.847-3.556 0-1.438-1.208-2.127-1.27-2.127-.236 1.234-.868 3.31-3.644 3.31-1.618 0-3.013-1.118-3.013-2.582 0-2.09 1.984-2.847 3.55-2.847.586 0 1.294.04 1.663.114 0-.637-.54-1.728-1.9-1.728-1.25 0-1.566.405-1.967.868ZM8.716 8.19c-2.04 0-2.304.87-2.304 1.416 0 .878 1.043 1.168 1.6 1.168 1.02 0 2.067-.282 2.232-2.423a6.2 6.2 0 0 0-1.528-.161' },
] as const

type Site = (typeof SITES)[number]

export function HomeLinks({
  shown,
  change,
}: {
  shown: BlogSettings
  change: (more: Partial<BlogSettings>) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<Site | null>(null)
  const chips = useRef(new Map<Site['field'], HTMLButtonElement>())
  function finish(site: Site, address?: string) {
    if (address !== undefined) change({ [site.field]: address })
    flushSync(() => setOpen(null))
    chips.current.get(site.field)?.focus({ preventScroll: true })
  }
  return (
    <>
      <div className="home-links">
        {SITES.map((site) => (
          <button
            key={site.field}
            type="button"
            ref={(chip) => {
              if (chip) chips.current.set(site.field, chip)
            }}
            className={'link-chip ' + (shown[site.field] ? '' : 'none-yet')}
            aria-expanded={open === site}
            onClick={() => setOpen(open === site ? null : site)}
          >
            {shown[site.field] ? (
              <>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d={site.logo} />
                </svg>
                {site.name}
              </>
            ) : (
              <>
                <Plus />
                {t('home.links.add', { site: site.name })}
              </>
            )}
          </button>
        ))}
      </div>
      {open && (
        <LinkForm
          key={open.field}
          site={open}
          address={shown[open.field]}
          finish={(address) => finish(open, address)}
        />
      )}
    </>
  )
}

function LinkForm({
  site,
  address,
  finish,
}: {
  site: Site
  address: string
  finish: (address?: string) => void
}) {
  const { t } = useTranslation()
  const [wrong, setWrong] = useState(false)
  return (
    <form
      className="home-link"
      onSubmit={(event) => {
        event.preventDefault()
        const typed = String(new FormData(event.currentTarget).get('address'))
        const full = fullAddress(typed)
        if (full === null) setWrong(true)
        else finish(full)
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
        event.preventDefault()
        finish()
      }}
    >
      <input
        name="address"
        inputMode="url"
        autoComplete="off"
        autoFocus
        defaultValue={address}
        aria-label={t('home.links.address', { site: site.name })}
        aria-invalid={wrong || undefined}
        placeholder={site.example + t('home.links.id')}
      />
      <Button variant="secondary">{t('home.links.done')}</Button>
      {address && (
        <Button type="button" variant="ghost" onClick={() => finish('')}>
          {t('home.links.remove')}
        </Button>
      )}
      {wrong && <p role="alert">{t('home.links.wrong')}</p>}
    </form>
  )
}

function fullAddress(typed: string): string | null {
  const address = typed.trim()
  if (!address) return ''
  const full = /^[a-z][a-z0-9+.-]*:/i.test(address) ? address : `https://${address}`
  if (!URL.canParse(full)) return null
  const { protocol, hostname } = new URL(full)
  return /^https?:$/.test(protocol) && hostname.includes('.') ? full : null
}
