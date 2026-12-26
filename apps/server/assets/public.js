{
  const root = document.documentElement
  const narrowScreen = window.matchMedia('(max-width: 959px)')

  const browserMemory = {
    read(key) {
      try {
        return window.localStorage.getItem(key)
      } catch {
        return null
      }
    },
    write(key, value) {
      try {
        window.localStorage.setItem(key, value)
      } catch {
        return
      }
    },
  }

  const scripting = {
    beforePaint() {
      root.dataset.js = 'on'
    },
  }

  const studio = {
    beforePaint() {
      if (window.frameElement?.dataset.reader === 'whole') root.dataset.studio = 'whole'
    },
  }

  const THEME_MEMORY = 'artisan-theme'
  const darkDevice = window.matchMedia('(prefers-color-scheme: dark)')

  const theme = {
    remembered() {
      const value = browserMemory.read(THEME_MEMORY)
      return value === 'light' || value === 'dark' ? value : null
    },
    wanted() {
      return theme.remembered() ?? (darkDevice.matches ? 'dark' : 'light')
    },
    apply(name) {
      root.dataset.theme = name
      theme.showState()
    },
    showState() {
      const label = root.dataset.theme === 'dark' ? '라이트 모드' : '다크 모드'
      for (const button of document.querySelectorAll('[data-theme-toggle]')) {
        button.setAttribute('aria-label', label)
        button.dataset.hint = label
      }
    },
    beforePaint() {
      root.dataset.theme = theme.wanted()
    },
    ready() {
      theme.showState()
      for (const button of document.querySelectorAll('[data-theme-toggle]')) {
        button.addEventListener('click', () => {
          const next = root.dataset.theme === 'dark' ? 'light' : 'dark'
          browserMemory.write(THEME_MEMORY, next)
          theme.apply(next)
        })
      }
      darkDevice.addEventListener('change', () => theme.apply(theme.wanted()))
      window.addEventListener('pageshow', () => theme.apply(theme.wanted()))
    },
  }

  const drawer = {
    isOpen() {
      return root.dataset.drawer === 'open'
    },
    open() {
      root.dataset.drawer = 'open'
      drawer.showState()
      document.querySelector('.side [data-sidebar-toggle]')?.focus({ preventScroll: true })
    },
    close() {
      if (!drawer.isOpen()) return
      delete root.dataset.drawer
      drawer.showState()
    },
    dismiss() {
      if (!drawer.isOpen()) return
      drawer.close()
      document.querySelector('[data-drawer-open]')?.focus({ preventScroll: true })
    },
    toggle() {
      if (drawer.isOpen()) drawer.dismiss()
      else drawer.open()
    },
    showState() {
      const open = drawer.isOpen()
      document.querySelector('[data-main]')?.toggleAttribute('inert', open)
      for (const button of document.querySelectorAll('[data-drawer-open]')) {
        button.setAttribute('aria-expanded', String(open))
      }
    },
    ready() {
      for (const button of document.querySelectorAll('[data-drawer-open]')) {
        button.addEventListener('click', (event) => {
          event.preventDefault()
          drawer.open()
        })
      }
      for (const veil of document.querySelectorAll('[data-drawer-close]')) {
        veil.addEventListener('click', (event) => {
          event.preventDefault()
          drawer.dismiss()
        })
      }
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') drawer.dismiss()
      })
      window.addEventListener('pageshow', () => drawer.close())
      narrowScreen.addEventListener('change', () => drawer.close())
    },
  }

  const topics = {
    isOpen() {
      return root.dataset.topics === 'open'
    },
    toggle() {
      if (topics.isOpen()) topics.close()
      else {
        root.dataset.topics = 'open'
        topics.showState()
        sidebar.showCurrentCategory()
      }
    },
    close() {
      delete root.dataset.topics
      topics.showState()
    },
    showState() {
      document.querySelector('[data-topics-toggle]')?.setAttribute('aria-expanded', String(topics.isOpen()))
    },
    ready() {
      const button = document.querySelector('[data-topics-toggle]')
      if (!button) return
      const panel = document.getElementById(button.getAttribute('aria-controls'))
      button.addEventListener('click', topics.toggle)
      document.addEventListener('pointerdown', (event) => {
        if (!button.contains(event.target) && !panel.contains(event.target)) topics.close()
      })
      document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || !topics.isOpen()) return
        topics.close()
        button.focus({ preventScroll: true })
      })
      document.addEventListener('focusin', (event) => {
        if (topics.isOpen() && !button.contains(event.target) && !panel.contains(event.target)) topics.close()
      })
      window.addEventListener('blur', topics.close)
    },
  }

  const SIDEBAR_MEMORY = 'artisan-sidebar'

  const sidebar = {
    applyRemembered() {
      if (browserMemory.read(SIDEBAR_MEMORY) === 'closed') root.dataset.sidebar = 'closed'
      else delete root.dataset.sidebar
      sidebar.showState()
    },
    beforePaint() {
      sidebar.applyRemembered()
    },
    toggle() {
      const closing = root.dataset.sidebar !== 'closed'
      if (closing) root.dataset.sidebar = 'closed'
      else delete root.dataset.sidebar
      browserMemory.write(SIDEBAR_MEMORY, closing ? 'closed' : 'open')
      sidebar.showState()
    },
    showState() {
      topics.close()
      const closed = root.dataset.sidebar === 'closed' && !narrowScreen.matches
      const label = closed ? '사이드바 펼치기' : '사이드바 접기'
      for (const button of document.querySelectorAll('[data-sidebar-toggle]')) {
        button.setAttribute('aria-label', label)
        button.dataset.hint = `${label} ⌘\\`
      }
    },
    showCurrentCategory() {
      const row = document.querySelector('#topics [aria-current]')
      if (!row) return
      const scroller = topics.isOpen() ? row.closest('#topics') : row.closest('[data-side-scroll]')
      const inside = scroller.getBoundingClientRect()
      const { top, bottom } = row.getBoundingClientRect()
      if (top < inside.top || bottom > inside.bottom) scroller.scrollTop += top - inside.top - inside.height / 3
    },
    ready() {
      sidebar.showState()
      sidebar.showCurrentCategory()
      for (const button of document.querySelectorAll('[data-sidebar-toggle]')) {
        button.addEventListener('click', () => {
          if (narrowScreen.matches) drawer.dismiss()
          else sidebar.toggle()
        })
      }
      document.addEventListener('keydown', (event) => {
        const shortcut = event.key === '\\' && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey
        if (!shortcut) return
        event.preventDefault()
        if (narrowScreen.matches) drawer.toggle()
        else sidebar.toggle()
      })
      window.addEventListener('pageshow', () => sidebar.applyRemembered())
      window.addEventListener('storage', (event) => {
        if (event.key === SIDEBAR_MEMORY) sidebar.applyRemembered()
      })
      narrowScreen.addEventListener('change', () => sidebar.showState())
    },
  }

  const POST_VIEW_MEMORY = 'artisan-post-view'

  const postView = {
    known(name) {
      return name === 'list' || name === 'card' ? name : null
    },
    wanted() {
      const asked = new URLSearchParams(window.location.search).get('view')
      return postView.known(asked) ?? postView.known(browserMemory.read(POST_VIEW_MEMORY))
    },
    current() {
      return root.dataset.postView === 'card' ? 'card' : 'list'
    },
    applyWanted() {
      const wanted = postView.wanted()
      if (wanted && root.dataset.postView) root.dataset.postView = wanted
    },
    beforePaint() {
      postView.applyWanted()
    },
    showState() {
      const view = postView.current()
      for (const link of document.querySelectorAll('[data-view-link]')) {
        if (link.dataset.viewLink === view) link.setAttribute('aria-current', 'true')
        else link.removeAttribute('aria-current')
      }
      for (const link of document.querySelectorAll('[data-list-link]')) {
        const url = new URL(link.href)
        if (view === 'card') url.searchParams.set('view', 'card')
        else url.searchParams.delete('view')
        link.href = `${url.pathname}${url.search}`
      }
      for (const field of document.querySelectorAll('[data-view-field]')) field.disabled = view !== 'card'
    },
    ready() {
      const links = document.querySelectorAll('[data-view-link]')
      if (!links.length) return
      postView.showState()
      for (const link of links) {
        link.addEventListener('click', (event) => {
          event.preventDefault()
          root.dataset.postView = link.dataset.viewLink
          browserMemory.write(POST_VIEW_MEMORY, postView.current())
          postView.showState()
          postList.remember()
        })
      }
      window.addEventListener('pageshow', () => {
        postView.applyWanted()
        postView.showState()
      })
    },
  }

  const postList = {
    list: null,
    zone: null,
    busy: false,
    observer: null,
    state() {
      const { searchText, sort, first, loaded } = postList.list.dataset
      return { searchText, sort, first: Number(first), loaded: Number(loaded) }
    },
    address(page, { searchText, sort, loaded }) {
      const query = new URLSearchParams()
      if (searchText) query.set('q', searchText)
      if (page > 1) query.set('page', page)
      if (sort === 'old') query.set('sort', 'old')
      if (postView.current() === 'card') query.set('view', 'card')
      if (loaded > page) query.set('loaded', loaded)
      const pairs = query.toString()
      return pairs ? `${window.location.pathname}?${pairs}` : window.location.pathname
    },
    remember() {
      const state = postList.state()
      window.history.replaceState(window.history.state, '', postList.address(state.first, state))
    },
    append(incoming) {
      const items = [...incoming.querySelectorAll('.post-item')].map((item) => document.importNode(item, true))
      postList.list.querySelector('ul').append(...items)
    },
    async loadMore() {
      const { zone, list } = postList
      const link = zone.querySelector('[data-more-link]')
      if (postList.busy || !link) return
      postList.busy = true
      delete zone.dataset.failed
      zone.querySelector('[data-more-busy]')?.removeAttribute('hidden')
      try {
        const state = postList.state()
        const response = await fetch(postList.address(state.loaded + 1, { ...state, loaded: 1 }), {
          credentials: 'same-origin',
        })
        if (!response.ok) throw new Error(String(response.status))
        const next = new DOMParser().parseFromString(await response.text(), 'text/html')
        const incoming = next.querySelector('[data-post-list]')
        if (!incoming) throw new Error('no list')
        postList.append(incoming)
        list.dataset.loaded = String(state.loaded + 1)
        const incomingZone = next.querySelector('[data-more-zone]')
        zone.replaceChildren(...(incomingZone ? [...incomingZone.children].map((c) => document.importNode(c, true)) : []))
        postView.showState()
        postList.remember()
      } catch {
        zone.dataset.failed = ''
      } finally {
        zone.querySelector('[data-more-busy]')?.setAttribute('hidden', '')
        postList.busy = false
      }
      if (!('failed' in zone.dataset) && zone.querySelector('[data-more-link]')) {
        postList.observer.unobserve(zone)
        postList.observer.observe(zone)
      }
    },
    showCurrentChoice() {
      const chips = document.querySelector('[data-chips]')
      const current = chips?.querySelector('[aria-current]')
      if (current) chips.scrollLeft = current.offsetLeft - (chips.clientWidth - current.offsetWidth) / 2
    },
    ready() {
      postList.showCurrentChoice()
      postList.list = document.querySelector('[data-post-list]')
      postList.zone = document.querySelector('[data-more-zone]')
      if (!postList.list || !postList.zone) return
      postList.observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) postList.loadMore()
        },
        { rootMargin: '0px 0px 300px 0px' },
      )
      postList.observer.observe(postList.zone)
    },
  }

  const TIP_GAP_PX = 8

  const writingRecord = {
    show(record, view) {
      for (const tab of record.querySelectorAll('[data-record-tab]')) {
        tab.setAttribute('aria-pressed', String(tab.dataset.recordTab === view))
      }
      for (const part of record.querySelectorAll('[data-record-view]')) part.hidden = part.dataset.recordView !== view
    },
    showTip(tip, cell) {
      if (cell.title) {
        cell.dataset.about = cell.title
        cell.removeAttribute('title')
      }
      tip.textContent = cell.dataset.about
      tip.hidden = false
      const { left, width, top } = cell.getBoundingClientRect()
      const half = tip.offsetWidth / 2 + TIP_GAP_PX
      tip.style.left = `${Math.min(Math.max(left + width / 2, half), root.clientWidth - half)}px`
      tip.style.top = `${top - tip.offsetHeight - TIP_GAP_PX}px`
    },
    ready() {
      const record = document.querySelector('[data-record]')
      const tip = document.querySelector('[data-tip]')
      if (!record || !tip) return
      const scroller = record.querySelector('[data-record-scroll]')
      scroller.scrollLeft = scroller.scrollWidth
      record.addEventListener('click', (event) => {
        const tab = event.target.closest('[data-record-tab]')
        if (tab) writingRecord.show(record, tab.dataset.recordTab)
      })
      document.addEventListener('pointerover', (event) => {
        const cell = event.target instanceof Element && event.target.closest('[data-record-scroll] :is([title], [data-about])')
        if (cell) writingRecord.showTip(tip, cell)
        else tip.hidden = true
      })
      document.addEventListener('scroll', () => (tip.hidden = true), { passive: true, capture: true })
    },
  }

  const onNextFrame = (draw) => {
    let queued = false
    return () => {
      if (queued) return
      queued = true
      window.requestAnimationFrame(() => {
        queued = false
        draw()
      })
    }
  }

  const TOAST_SHOWN_MS = 1700

  const toast = {
    timer: 0,
    show(message) {
      const element = document.querySelector('[data-toast]')
      if (!element) return
      element.textContent = message
      element.dataset.shown = ''
      window.clearTimeout(toast.timer)
      toast.timer = window.setTimeout(() => delete element.dataset.shown, TOAST_SHOWN_MS)
    },
  }

  const copying = {
    async copy(text, done) {
      try {
        await navigator.clipboard.writeText(text)
        toast.show(done)
      } catch {
        toast.show('복사하지 못했어요')
      }
    },
    ready() {
      document.addEventListener('click', (event) => {
        if (!(event.target instanceof Element)) return
        const link = event.target.closest('[data-copy-link]')
        if (link) {
          copying.copy(link.dataset.copyLink, '링크를 복사했어요')
          return
        }
        const code = event.target.closest('[data-copy-code]')?.closest('[data-code-block]')?.querySelector('pre')
        if (code) copying.copy(code.textContent, '코드를 복사했어요')
      })
    },
  }

  const readingBar = {
    ready() {
      const bar = document.querySelector('[data-reading-bar]')
      if (!bar) return
      const draw = () => {
        const scrollable = root.scrollHeight - window.innerHeight
        const read = scrollable > 0 ? Math.min(1, window.scrollY / scrollable) : 0
        bar.style.scale = `${read} 1`
      }
      window.addEventListener('scroll', onNextFrame(draw), { passive: true })
      window.addEventListener('resize', onNextFrame(draw))
      draw()
    },
  }

  const BOTTOM_SLACK_PX = 4
  const PASSED_LINE_SLACK_PX = 8

  const contents = {
    entries: [],
    nav: null,
    pinned: null,
    passedLine: 0,
    reading() {
      if (contents.pinned) return contents.pinned
      const headings = contents.entries.map((entry) => entry.heading)
      const scrollable = root.scrollHeight - window.innerHeight
      const atBottom = scrollable > 0 && window.scrollY >= scrollable - BOTTOM_SLACK_PX
      const line = atBottom ? window.innerHeight : contents.passedLine
      return headings.filter((heading) => heading.getBoundingClientRect().top < line).at(-1) ?? null
    },
    show() {
      const reading = contents.reading()
      for (const { link, heading } of contents.entries) {
        const here = heading === reading
        if (here === link.hasAttribute('aria-current')) continue
        if (!here) {
          link.removeAttribute('aria-current')
          continue
        }
        link.setAttribute('aria-current', 'location')
        contents.nav.scrollTop = link.offsetTop - contents.nav.clientHeight / 2
      }
    },
    headingOf(link) {
      const id = link.getAttribute('href')?.slice(1)
      return id ? document.getElementById(id) : null
    },
    ready() {
      contents.nav = document.querySelector('aside [data-contents]')
      if (!contents.nav) return
      contents.entries = [...contents.nav.querySelectorAll('a[href^="#"]')]
        .map((link) => ({ link, heading: contents.headingOf(link) }))
        .filter((entry) => entry.heading)
      if (!contents.entries.length) return
      const bar = document.querySelector('[data-top-bar]')
      const scrollMargin = parseFloat(getComputedStyle(contents.entries[0].heading).scrollMarginTop) || 0
      contents.passedLine = Math.max(bar?.offsetHeight ?? 0, scrollMargin) + PASSED_LINE_SLACK_PX
      document.addEventListener('click', (event) => {
        if (!(event.target instanceof Element)) return
        const link = event.target.closest('[data-contents] a[href^="#"], a[data-anchor]')
        const heading = link && contents.headingOf(link)
        if (!heading) return
        link.closest('[data-contents-fold]')?.removeAttribute('open')
        contents.pinned = heading
        contents.show()
      })
      const unpin = () => {
        if (!contents.pinned) return
        contents.pinned = null
        contents.show()
      }
      for (const type of ['wheel', 'touchmove', 'keydown']) window.addEventListener(type, unpin, { passive: true })
      window.addEventListener('scroll', onNextFrame(contents.show), { passive: true })
      window.addEventListener('resize', onNextFrame(contents.show))
      contents.show()
    },
  }

  const features = [scripting, studio, theme, drawer, topics, sidebar, postView, postList, writingRecord, copying, readingBar, contents]

  for (const feature of features) feature.beforePaint?.()

  const ready = () => {
    for (const feature of features) feature.ready?.()
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true })
  else ready()
}
