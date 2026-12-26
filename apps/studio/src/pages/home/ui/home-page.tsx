import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, PencilLine } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BlogMark, meQuery } from '@/entities/owner'
import { useReaderView } from '@/features/see-as-reader'
import type { BlogSettings } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { Button } from '@/shared/ui/button'
import { StudioBar } from '@/widgets/studio-bar'
import { blogQuery } from '../api/blog'
import { SITES } from '../model/links'
import { AutomaticParts } from './automatic-parts'
import './home.css'
import { ProfileWindow } from './profile-window'

export function HomePage() {
  const { t } = useTranslation()
  const { data: me } = useQuery(meQuery)
  const blog = useQuery(blogQuery)
  const [editing, setEditing] = useState(false)
  useReaderView({ key: 'home', path: '/' })
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  return (
    <>
      <StudioBar />
      <main className="page home">
        <header className="home-head">
          <div>
            <h1 className="page-title">{t('home.title')}</h1>
            <p>{t('home.help')}</p>
          </div>
          <div className="home-actions">
            <Button variant="ghost" size="sm" asChild>
              <a href={me?.public_url} target="_blank" rel="noopener">
                <ArrowUpRight />
                {t('postEdit.publish.view')}
              </a>
            </Button>
            <Button variant="secondary" size="sm" disabled={!blog.data} onClick={() => setEditing(true)}>
              <PencilLine />
              {t('home.edit')}
            </Button>
          </div>
        </header>
        {blog.isLoadingError && (
          <div role="alert" className="home-problem">
            <p>{errorMessage(blog.error)}</p>
            <Button variant="outline" onClick={() => blog.refetch()}>
              {t('common.retry')}
            </Button>
          </div>
        )}
        {blog.data && <Profile blog={blog.data} />}
        <AutomaticParts />
      </main>
      {editing && blog.data && <ProfileWindow blog={blog.data} close={() => setEditing(false)} />}
    </>
  )
}

function Profile({ blog }: { blog: BlogSettings }) {
  const { t } = useTranslation()
  const linked = SITES.filter(({ field }) => blog[field])
  return (
    <section className="home-profile" aria-label={t('home.profile')}>
      <BlogMark name={blog.name} picture={blog.picture} />
      <h2>{blog.name}</h2>
      {blog.description && <p className="intro">{blog.description}</p>}
      {linked.length > 0 && (
        <p className="links">
          {linked.map(({ field, name, logo }) => (
            <a key={field} href={blog[field]} target="_blank" rel="noopener">
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d={logo} />
              </svg>
              {name}
            </a>
          ))}
        </p>
      )}
    </section>
  )
}
