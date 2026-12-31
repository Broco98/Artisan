import { useTranslation } from 'react-i18next'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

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

export function MemoryText({ body }: { body: string }) {
  const { t } = useTranslation()
  return (
    <div className="post-body memory-text">
      <Markdown
        remarkPlugins={[remarkGfm]}
        remarkRehypeOptions={{ footnoteLabel: t('memory.footnotes') }}
        components={components}
      >
        {body}
      </Markdown>
    </div>
  )
}
