import { CatchBoundary } from '@tanstack/react-router'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { asShownInTextarea } from '../lib/line-ends'
import { isTooMuchToFormat, refuseDeepElements } from '../lib/too-much-to-format'

const OWN_IMAGE = '/media/'
const OUTSIDE = /^(https?:)?\/\//i

const components: Components = {
  h1: 'h2',
  h2: 'h3',
  h3: 'h4',
  h4: 'h5',
  h5: 'h6',
  a({ node: _, href, children, ...rest }) {
    if (!href) return <>{children}</>
    const outside = OUTSIDE.test(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {}
    return (
      <a {...rest} href={href} {...outside}>
        {children}
      </a>
    )
  },
  img({ src, alt, title }) {
    if (typeof src !== 'string' || src === '') return <>{alt}</>
    if (src.startsWith(OWN_IMAGE)) return <img src={src} alt={alt} title={title} loading="lazy" />
    return (
      <a href={src} target="_blank" rel="noopener noreferrer">
        {alt || src}
      </a>
    )
  },
  pre: ({ children }) => (
    <div data-code-block="">
      <pre>{children}</pre>
    </div>
  ),
  table: ({ children }) => (
    <div data-table="">
      <table>{children}</table>
    </div>
  ),
}

export const MemoryText = memo(function MemoryText({ body }: { body: string }) {
  if (isTooMuchToFormat(body)) return <PlainText body={body} />
  return (
    <CatchBoundary getResetKey={() => body} errorComponent={() => <PlainText body={body} />}>
      <FormattedText body={body} />
    </CatchBoundary>
  )
})

function FormattedText({ body }: { body: string }) {
  const { t } = useTranslation()
  return (
    <div className="post-body memory-text">
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[refuseDeepElements]}
        remarkRehypeOptions={{ footnoteLabel: t('memory.footnotes') }}
        components={components}
      >
        {body}
      </Markdown>
    </div>
  )
}

function PlainText({ body }: { body: string }) {
  const { t } = useTranslation()
  return (
    <>
      <p className="text-muted-foreground">{t('memory.plain')}</p>
      <textarea className="memory-plain" aria-label={t('memory.body')} readOnly value={asShownInTextarea(body)} />
    </>
  )
}
