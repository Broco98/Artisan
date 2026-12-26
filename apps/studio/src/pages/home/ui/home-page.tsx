import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { meQuery } from '@/entities/owner'
import { errorMessage } from '@/shared/lib/error-message'
import { Button } from '@/shared/ui/button'
import { StudioBar } from '@/widgets/studio-bar'
import { useHomeDraft } from '../model/use-home-draft'
import { AutomaticParts } from './automatic-parts'
import './home.css'
import { HomeLinks } from './home-links'

const PLACES = [
  { field: 'name', most: 60 },
  { field: 'tagline', most: 80 },
  { field: 'description', most: 300 },
] as const

export function HomePage() {
  const { t } = useTranslation()
  const { data: me } = useQuery(meQuery)
  const { blog, shown, changed, apply, edit, reset } = useHomeDraft()
  const actions = useRef<HTMLDivElement>(null)
  const [initial = ''] = shown?.name.trim() ?? ''
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  function backToActions(act: () => void) {
    act()
    actions.current?.focus()
  }
  return (
    <>
      <StudioBar />
      <main className="page home">
        <header className="home-head">
          <div>
            <h1>{t('home.title')}</h1>
            <p>{t('home.help')}</p>
          </div>
          <div className="home-actions" ref={actions} tabIndex={-1} role="group" aria-label={t('home.actions')}>
            {changed && shown ? (
              <>
                <span role="status">{t('home.onlyMine')}</span>
                <Button variant="ghost" size="sm" disabled={apply.isPending} onClick={() => backToActions(reset)}>
                  {t('common.undo')}
                </Button>
                <Button
                  disabled={apply.isPending || !shown.name.trim()}
                  onClick={() => backToActions(() => apply.mutate())}
                >
                  {t('home.apply')}
                </Button>
              </>
            ) : (
              <Button variant="secondary" asChild>
                <a href={me?.public_url} target="_blank" rel="noopener">
                  <ArrowUpRight />
                  {t('postEdit.publish.view')}
                </a>
              </Button>
            )}
          </div>
        </header>
        {apply.isError && (
          <p role="alert" className="home-problem">
            {errorMessage(apply.error)}
          </p>
        )}
        {blog.isLoadingError && (
          <div role="alert" className="home-problem">
            <p>{errorMessage(blog.error)}</p>
            <Button variant="outline" onClick={() => blog.refetch()}>
              {t('common.retry')}
            </Button>
          </div>
        )}
        {shown && (
          <section className="home-profile" aria-label={t('home.profile')}>
            <span className="mark" aria-hidden="true">
              {initial.toUpperCase()}
            </span>
            {PLACES.map(({ field, most }) => (
              <PlaceText
                key={field}
                className={'home-' + field}
                label={t(`home.${field}.label`)}
                placeholder={t(`home.${field}.placeholder`)}
                most={most}
                value={shown[field]}
                change={(value) => edit({ [field]: value })}
              />
            ))}
            <HomeLinks shown={shown} change={edit} />
          </section>
        )}
        <p className="automatic">{t('home.automatic')}</p>
        <AutomaticParts />
      </main>
    </>
  )
}

function PlaceText({
  className,
  label,
  placeholder,
  most,
  value,
  change,
}: {
  className: string
  label: string
  placeholder: string
  most: number
  value: string
  change: (value: string) => void
}) {
  const box = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const text = box.current
    if (!text) return
    const fit = () => {
      text.style.height = 'auto'
      text.style.height = `${text.scrollHeight + text.offsetHeight - text.clientHeight}px`
    }
    fit()
    let width = text.offsetWidth
    const observer = new ResizeObserver(() => {
      if (text.offsetWidth === width) return
      width = text.offsetWidth
      fit()
    })
    observer.observe(text)
    return () => observer.disconnect()
  }, [value])
  return (
    <label className={'home-field ' + className}>
      <span>{label}</span>
      <textarea
        ref={box}
        rows={1}
        maxLength={most}
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => change(event.target.value.replace(/\n/g, ' '))}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault()
        }}
      />
    </label>
  )
}
