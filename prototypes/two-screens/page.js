const root = document.documentElement
const shell = document.getElementById('shell')
const find = document.getElementById('find')
const jot = document.getElementById('jot')
const toast = document.getElementById('say')
const trial = document.getElementById('trial')
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const APPLE = /Mac|iPhone|iPad/.test(navigator.userAgent)
const KEY = { find: APPLE ? '⌘ K' : 'Ctrl K', turn: APPLE ? '⌘ .' : 'Ctrl .', keep: APPLE ? '⌘ ↵' : 'Ctrl ↵', jot: APPLE ? '⌥ N' : 'Alt N' }
const NONE = 'none'
const IDEAS = 'ideas'
const TRASH = 'trash'
const MINE_ONLY = [NONE, IDEAS, TRASH]

const state = { posts: [], ideas: [], front: [], at: 'home', lens: 'mine', amount: 'some', show: 'out', only: 'all', open: new Set(['make', 'design']), publishing: false, ideasOpen: false, tag: '', trash: [], width: 'wide', change: 0, editing: 0, fresh: 0 }

const shapes = {
  home: '<path d="M4 11.5 12 5l8 6.500M6 10v9h12v-9"/>',
  posts: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 9.700h16M4 14.300h16"/>',
  tray: '<path d="M4 13h4.500l1.5 3h4l1.5-3H20M6 5h12l2 8v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5z"/>',
  pen: '<path d="M12 20h8M16.5 4.500a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  right: '<path d="m9.5 6 6 6-6 6"/>',
  down: '<path d="m6 9.5 6 6 6-6"/>',
  up: '<path d="m6 14.5 6-6 6 6"/>',
  close: '<path d="m7 7 10 10M17 7 7 17"/>',
  check: '<path d="m5 12.5 4.5 4.500L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="2.6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.700l1-1"/>',
  globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.6 2.4 3.6 5 3.6 8s-1 5.6-3.6 8c-2.6-2.4-3.6-5-3.6-8s1-5.6 3.6-8z"/>',
  lock: '<rect x="5.5" y="11" width="13" height="8.5" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  note: '<path d="M5 6.500A1.5 1.5 0 0 1 6.5 5h11A1.5 1.5 0 0 1 19 6.500V14l-5 5H6.500A1.5 1.5 0 0 1 5 17.500z"/><path d="M14 19v-5h5"/>',
  folder: '<path d="M4 7a1.5 1.5 0 0 1 1.5-1.500h4l2 2.500h7A1.5 1.5 0 0 1 20 9.500v8a1.5 1.5 0 0 1-1.5 1.500h-13A1.5 1.5 0 0 1 4 17.500z"/>',
  idea: '<path d="M9.5 18h5M10.5 21h3M8.5 14.500a5.5 5.5 0 1 1 7 0c-.7.6-1 1.2-1 2h-5c0-.8-.3-1.4-1-2z"/>',
  out: '<path d="M8 16 17 7M9 7h8v8"/>',
  phone: '<rect x="7" y="3.5" width="10" height="17" rx="2.5"/><path d="M11 17.5h2"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  photo: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="m4 16 4.5-4.5 4 4 2.5-2.5 5 5"/><circle cx="15.5" cy="9" r="1.2"/>',
  trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7"/>',
  back: '<path d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3"/>',
  theme: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor"/>',
}
const icon = (name, size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`
const safe = plainText
const each = (list, show) => list.map(show).join('')

const allShelves = () => shelves.flatMap((shelf) => [shelf, ...shelf.children])
const shelfOf = (id) => allShelves().find((shelf) => shelf.id === id)
const parentOf = (id) => shelves.find((shelf) => shelf.children.some((child) => child.id === id))
const shelfName = (id) => shelfOf(id)?.name ?? '미분류'
const within = (post, id) => (id === NONE ? !post.shelf : post.shelf === id || shelfOf(id)?.children?.some((child) => child.id === post.shelf))
const postOf = (id) => state.posts.find((post) => post.id === Number(id))
const newest = (posts) => [...posts].sort((a, b) => b.at - a.at)
const outPosts = () => newest(state.posts.filter((post) => post.out).map((post) => ({ id: post.id, ...post.out })))
const titleOf = (post) => (post.title.trim() ? safe(post.title) : '<span class="untitled">제목 없음</span>')
const textOf = (html) => blocksOf(html).map((block) => block.text).join(' ')
const firstWords = (post) => textOf(post.body).slice(0, 160)
const reading = (html) => `${Math.max(1, Math.round(textOf(html).length / 500))}분 읽기`
const addressOf = (id) => `${blog.host}/posts/${id}`
const isPost = () => typeof state.at === 'number'
const here = () => (isPost() ? postOf(state.at) : null)
const isMine = () => state.lens === 'mine'

function dateOf(time, whole = false) {
  const date = new Date(time)
  const day = `${date.getMonth() + 1}월 ${date.getDate()}일`
  return whole || date.getFullYear() !== new Date().getFullYear() ? `${date.getFullYear()}년 ${day}` : day
}
function ago(time) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / DAY)
  return days <= 0 ? '오늘' : days === 1 ? '어제' : dateOf(time)
}

function fit(field) {
  field.style.height = 'auto'
  field.style.height = `${field.scrollHeight}px`
}

let undoing
let leaving
function say(text, more = {}) {
  undoing = more.undo
  toast.innerHTML = `<span>${safe(text)}</span>${more.undo ? '<button type="button" data-do="undo">되돌리기</button>' : ''}`
  toast.dataset.shown = ''
  clearTimeout(leaving)
  leaving = setTimeout(() => delete toast.dataset.shown, more.undo ? 7000 : 3500)
}
function undoable(work, text) {
  const before = structuredClone(state.posts)
  const front = [...state.front]
  const ideas = structuredClone(state.ideas)
  const trash = structuredClone(state.trash)
  const at = state.at
  work()
  say(text, { undo: () => {
    Object.assign(state, { posts: before, front, ideas, trash, at, fresh: 0 })
    draw()
  } })
}

const crumbs = () => {
  if (state.at === 'home') return `<b>홈</b>`
  if (state.at === 'all') return `<b>전체 글</b>`
  if (state.at === IDEAS) return `<b>영감</b>`
  if (state.at === TRASH) return `<b>휴지통</b>`
  const post = here()
  const shelf = post ? post.shelf : state.at === NONE ? '' : state.at
  const parent = parentOf(shelf)
  const step = (id, name) => `<button type="button" data-go="${id}">${safe(name)}</button><i>/</i>`
  return post ? `${parent ? step(parent.id, parent.name) : ''}${step(shelf || NONE, shelfName(shelf))}<b data-crumb>${titleOf(post)}</b>` : `${parent ? step(parent.id, parent.name) : ''}<b>${safe(shelfName(shelf))}</b>`
}
function addressHere() {
  const path = state.at === 'home' ? '' : state.at === 'all' ? '/posts' : isPost() ? `/posts/${state.at}` : `/categories/${allShelves().findIndex((shelf) => shelf.id === state.at) + 1}`
  return `<button type="button" class="address" data-do="later" data-name="블로그 새 탭으로 열기" title="새 탭으로 열기">${icon('globe', 15)}<span>${blog.host}${path}</span>${icon('out', 14)}</button>`
}

function lensSwitch() {
  const face = (lens, name, sign) => `<button type="button" data-do="lens" data-lens="${lens}" aria-pressed="${state.lens === lens}">${state.lens === lens ? '<u></u>' : ''}<span>${icon(sign, 16)}${name}</span></button>`
  return `<div class="lens" role="group" aria-label="보는 사람" title="뒤집기 ${KEY.turn}">${face('mine', '내 화면', 'pen')}${face('reader', '독자 화면', 'globe')}</div>`
}

const widthSwitch = () => `<button type="button" class="icon-button width-button" data-do="width" aria-pressed="${state.width === 'phone'}" aria-label="휴대폰 너비로 보기" title="휴대폰 너비로 보기">${icon('phone')}</button>`

function topBar() {
  const post = here()
  return `<header class="top" data-lens="${state.lens}">
    <div class="top-left"><button type="button" class="icon-button menu-button" data-do="menu" aria-label="메뉴">${icon('menu', 20)}</button><nav class="crumbs" aria-label="위치">${isMine() ? crumbs() : addressHere()}</nav></div>
    ${lensSwitch()}
    <div class="top-right">${isMine() ? '' : widthSwitch()}${post ? postTools(post) : ''}</div>
  </header>`
}

const signature = (element) => {
  const { do: act, go: to, ...rest } = element?.dataset ?? {}
  if (!act && !to) return ''
  return `${act ? `[data-do="${act}"]` : `[data-go="${to}"]`}${['id', 'step', 'only', 'tag', 'lens', 'show', 'cover'].filter((name) => rest[name] !== undefined).map((name) => `[data-${name}="${CSS.escape(rest[name])}"]`).join('')}`
}
function draw() {
  const held = shell.contains(document.activeElement) ? signature(document.activeElement) : ''
  if (isPost() && !here()) state.at = 'home'
  if (!isMine() && MINE_ONLY.includes(state.at)) state.at = 'home'
  document.title = isMine() ? '내 화면' : blog.name
  shell.dataset.lens = state.lens
  shell.toggleAttribute('data-ideas', state.ideasOpen && isMine() && isPost())
  const scrolled = shell.querySelector('.side-scroll')?.scrollTop ?? 0
  shell.innerHTML = `${isMine() ? mySide() : readerSide()}<div class="main">${topBar()}${isMine() ? myPage() : `<div class="device" data-width="${state.width}">${readerPage()}</div>`}</div>${shell.hasAttribute('data-ideas') ? ideasPanel() : ''}<button type="button" class="veil" data-do="menu" tabindex="-1" aria-label="메뉴 닫기"></button>${isMine() ? '' : readerNote()}`
  shell.querySelector('.side-scroll').scrollTop = scrolled
  shell.querySelectorAll('textarea').forEach(fit)
  if (held) shell.querySelector(held)?.focus({ preventScroll: true })
  drawTrial()
  placeDress()
}

const movers = '[data-moves]'
function nameMovers() {
  const seen = new Set()
  shell.querySelectorAll(movers).forEach((row) => {
    const { top, bottom } = row.getBoundingClientRect()
    if (bottom < 0 || top > innerHeight || seen.has(row.dataset.moves)) return
    seen.add(row.dataset.moves)
    row.style.viewTransitionName = `row-${row.dataset.moves}`
    row.style.viewTransitionClass = 'row'
  })
}
function moving(work) {
  if (!document.startViewTransition || calm.matches) return work()
  nameMovers()
  const turning = document.startViewTransition(() => {
    work()
    nameMovers()
  })
  turning.finished.finally(() => shell.querySelectorAll(movers).forEach((row) => row.style.removeProperty('view-transition-name')))
}

const place = () => `?${new URLSearchParams({ at: state.at, lens: state.lens, amount: state.amount, theme: root.dataset.theme })}`
function go(at, lens = state.lens) {
  if (at !== state.at || lens !== state.lens) state.show = 'out'
  if (String(at) !== String(state.at)) state.fresh = lens === 'reader' && at === 'home' ? state.fresh : 0
  Object.assign(state, { at: /^\d+$/.test(at) ? Number(at) : at, lens, publishing: false })
  reveal()
  delete root.dataset.drawer
  history.pushState(null, '', place())
  draw()
  scrollTo(0, 0)
}
function reveal() {
  const shelf = here()?.shelf
  if (shelf) [shelf, parentOf(shelf)?.id].filter(Boolean).forEach((id) => state.open.add(id))
}
function turn(lens) {
  if (lens === state.lens) return
  const top = scrollY
  moving(() => {
    Object.assign(state, { lens, publishing: false, show: here()?.out ? 'out' : 'now' })
    history.replaceState(null, '', place())
    draw()
    scrollTo(0, top)
  })
}

function closePops(except) {
  document.querySelectorAll('.pop:not([hidden], .slash, .dress)').forEach((pop) => {
    if (pop === except || pop.contains(except)) return
    pop.hidden = true
    pop.previousElementSibling?.setAttribute('aria-expanded', 'false')
  })
}

function drawFound() {
  const words = find.querySelector('input').value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const pool = find.dataset.for === 'front' ? outPosts().filter((post) => !state.front.includes(post.id)) : isMine() ? newest(state.posts) : outPosts()
  const found = pool.filter((post) => words.every((word) => `${post.title} ${textOf(post.body)} ${shelfName(post.shelf)}`.toLowerCase().includes(word))).slice(0, 8)
  find.querySelector('.found').innerHTML = found.length ? each(found, (post) => `<button type="button" data-do="found" data-id="${post.id}"><span class="line"><b>${titleOf(post)}</b> ${safe(firstWords(post))}</span><span class="where">${safe(shelfName(post.shelf))}</span></button>`) : '<p class="nothing">맞는 글이 없어요</p>'
  const typed = find.querySelector('input').value.trim()
  if (typed && isMine() && find.dataset.for !== 'front') find.querySelector('.found').insertAdjacentHTML('beforeend', `<hr><button type="button" data-do="write-named">${icon('plus')}<span class="line"><b>${safe(typed)}</b> 제목으로 새 글 쓰기</span></button>`)
  find.querySelector('.found button')?.setAttribute('data-at', '')
}
function openFind(purpose = '') {
  find.dataset.for = purpose
  find.innerHTML = `<label>${icon('search')}<input placeholder="${purpose === 'front' ? '앞에 세울 글 찾기' : isMine() ? '내 글에서 찾기' : '공개된 글에서 찾기'}" aria-label="찾을 말" autocomplete="off"></label><div class="found"></div>`
  drawFound()
  find.showModal()
}
function stepFound(step) {
  const rows = [...find.querySelectorAll('.found button')]
  const at = rows.findIndex((row) => row.hasAttribute('data-at'))
  rows[at]?.removeAttribute('data-at')
  rows[(at + step + rows.length) % rows.length]?.setAttribute('data-at', '')
}

function drawTrial() {
  trial.innerHTML = `<b>시안</b>${each([['some', '보통'], ['none', '처음'], ['many', '많음']], ([amount, name]) => `<button type="button" data-do="amount" data-amount="${amount}" aria-pressed="${state.amount === amount}">${name}</button>`)}<button type="button" data-do="theme" aria-label="밝기 바꾸기">${icon('theme', 16)}</button>`
}
function begin(amount) {
  state.amount = amount
  state.posts = samplePosts(amount)
  state.trash = []
  state.ideas = amount === 'none' ? [] : gathered.map(({ days, ...idea }, id) => ({ id: id + 1, ...idea, at: Date.now() - days * DAY, used: [] }))
  state.front = amount === 'none' ? [] : [state.posts.find((post) => post.title === '느린 도구를 고르는 이유').id]
}

const acts = {
  width() {
    state.width = state.width === 'phone' ? 'wide' : 'phone'
    const top = scrollY
    moving(() => {
      draw()
      scrollTo(0, top)
    })
  },
  'write-named'() {
    const title = find.querySelector('input').value.trim()
    find.close()
    acts.write({ shelf: '' })
    here().title = title
    draw()
    focusBody()
  },
  undo() {
    undoing?.()
    delete toast.dataset.shown
  },
  lens: ({ lens }) => turn(lens),
  find: () => openFind(),
  found({ id }) {
    find.close()
    if (find.dataset.for !== 'front') return go(id)
    state.front.push(Number(id))
    draw()
  },
  fold({ id }) {
    state.open.has(id) ? state.open.delete(id) : state.open.add(id)
    draw()
  },
  menu() {
    root.dataset.drawer === 'open' ? delete root.dataset.drawer : (root.dataset.drawer = 'open')
  },
  pop(_, button) {
    const pop = button.nextElementSibling
    closePops(pop)
    pop.hidden = !pop.hidden
    button.setAttribute('aria-expanded', String(!pop.hidden))
  },
  later: ({ name }) => say(`${name}: 이 시안에는 없어요`),
  amount({ amount }) {
    begin(amount)
    go('home', state.lens)
  },
  theme() {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
    history.replaceState(null, '', place())
  },
}

document.addEventListener('click', (event) => {
  const from = event.target
  closePops(from.closest('.holder')?.querySelector('.pop') ?? from)
  if (from === find) find.close()
  if (state.publishing && !from.closest('.holder, .find')) {
    state.publishing = false
    shell.querySelector('.publish')?.remove()
  }
  const link = from.closest('[data-go]')
  if (link) {
    event.preventDefault()
    return go(link.dataset.go, link.dataset.face ?? state.lens)
  }
  if (from.closest('.reader-page a[href]')) {
    const anchor = from.closest('a[href]').getAttribute('href')
    if (!anchor.startsWith('#')) event.preventDefault()
  }
  const button = from.closest('[data-do]')
  if (button) acts[button.dataset.do]?.(button.dataset, button, event)
})
document.addEventListener('keydown', (event) => {
  if (event.isComposing) return
  const command = event.metaKey || event.ctrlKey
  if (command && event.key === '.') {
    event.preventDefault()
    return turn(isMine() ? 'reader' : 'mine')
  }
  if (command && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    return find.open ? find.close() : openFind()
  }
  if (find.open) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      stepFound(event.key === 'ArrowDown' ? 1 : -1)
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      find.querySelector('[data-at]')?.click()
    }
    return
  }
  if (event.altKey && event.code === 'KeyN') {
    event.preventDefault()
    return openJot()
  }
  if (event.key === 'Escape') {
    closePops()
    delete root.dataset.drawer
    if (state.publishing) acts.publish()
    else if (jot.contains(event.target)) jot.hidden = true
  }
  if (command && event.key === 'Enter' && jot.contains(event.target)) acts['jot-keep']()
})
document.addEventListener('input', (event) => {
  if (event.target.tagName === 'TEXTAREA') fit(event.target)
  if (find.contains(event.target)) drawFound()
})
addEventListener('popstate', () => {
  read()
  draw()
})
let width = innerWidth
addEventListener('resize', () => {
  if (innerWidth === width) return
  width = innerWidth
  shell.querySelectorAll('textarea').forEach(fit)
})
function read() {
  const asked = new URLSearchParams(location.search)
  const at = asked.get('at') ?? 'home'
  Object.assign(state, { at: /^\d+$/.test(at) ? Number(at) : at, lens: asked.get('lens') === 'reader' ? 'reader' : 'mine', publishing: false })
  if (isPost()) state.show = here()?.out ? 'out' : 'now'
  return asked
}
