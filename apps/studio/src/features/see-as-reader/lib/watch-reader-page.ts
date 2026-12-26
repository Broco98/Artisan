import { readerPlace, type ReaderPlace } from './reader-place'

interface Watching {
  follow: (place: ReaderPlace) => void
  turnBack: () => void
  drawer: (open: boolean) => void
}

export function watchReaderPage(page: Document, { follow, turnBack, drawer }: Watching) {
  const view = page.defaultView
  if (!view) return
  page.addEventListener(
    'click',
    (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (!(event.target instanceof view.Element)) return
      const href = event.target.closest('a[href]')?.getAttribute('href')
      if (!href) return
      event.preventDefault()
      if (href.startsWith('#')) {
        page.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView()
        return
      }
      const url = new URL(href, window.location.origin)
      const place = url.origin === window.location.origin ? readerPlace(url.pathname) : null
      if (!place) window.open(url, '_blank', 'noopener')
      else if (url.pathname === view.location.pathname) view.location.replace(url)
      else follow(place)
    },
    true,
  )
  page.addEventListener('keydown', (event) => {
    if (isTurnKey(event)) {
      event.preventDefault()
      turnBack()
    }
    if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))
    }
  })
  new view.MutationObserver(() => drawer(page.documentElement.dataset.drawer === 'open')).observe(page.documentElement, {
    attributeFilter: ['data-drawer'],
  })
}

export function chosenInList(page: Document | null | undefined) {
  const list = page?.querySelector<HTMLElement>('[data-post-list]')
  if (!page || !list) return {}
  return {
    grid: page.documentElement.dataset.postView === 'card' || undefined,
    oldest: list.dataset.sort === 'old' || undefined,
  }
}

export const isTurnKey = (event: KeyboardEvent) => event.key === '.' && (event.metaKey || event.ctrlKey)
