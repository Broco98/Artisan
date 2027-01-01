import { isReaderKey } from './reader-key'

interface Watching {
  go: (path: string) => void
  close: () => void
}

const NOT_A_BLOG_PAGE = /^\/(admin|api)(\/|$)|\.\w+$/

const isBlogPage = ({ origin, pathname }: URL) => origin === window.location.origin && !NOT_A_BLOG_PAGE.test(pathname)

const pathOf = ({ pathname, search, hash }: URL) => pathname + search + hash

export function watchBlogPage(page: Document, { go, close }: Watching) {
  const view = page.defaultView
  if (!view) return
  let somethingIsUnfolded = false

  view.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (!(event.target instanceof view.Element)) return
    const link = event.target.closest<HTMLAnchorElement>('a[href]')
    const href = link?.getAttribute('href')
    if (!link || !href || !/^https?:$/.test(link.protocol)) return
    event.preventDefault()
    if (href.startsWith('#')) {
      page.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView()
      return
    }
    const url = new URL(link.href)
    if (isBlogPage(url)) go(pathOf(url))
    else window.open(url, '_blank', 'noopener')
  })

  view.addEventListener('submit', (event) => {
    const form = event.target
    if (event.defaultPrevented || !(form instanceof view.HTMLFormElement) || form.method !== 'get') return
    event.preventDefault()
    const url = new URL(form.action)
    url.search = String(new URLSearchParams([...new FormData(form)].map(([name, value]) => [name, String(value)])))
    go(pathOf(url))
  })

  view.addEventListener(
    'keydown',
    () => {
      somethingIsUnfolded = page.querySelector('[aria-expanded="true"]') !== null
    },
    true,
  )
  view.addEventListener('keydown', (event) => {
    const leaves = event.key === 'Escape' && !event.isComposing && !event.defaultPrevented && !somethingIsUnfolded
    if (!leaves && !isReaderKey(event)) return
    event.preventDefault()
    close()
  })
}
