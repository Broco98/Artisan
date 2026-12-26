const root = document.documentElement
const app = document.getElementById('app')
const quick = document.getElementById('quick')
const find = document.getElementById('find')
const toast = document.getElementById('toast')
const bar = document.getElementById('switch')
const asked = new URLSearchParams(location.search)
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const APPLE = /Mac|iPhone|iPad/.test(navigator.userAgent)
const KEY = { find: APPLE ? '⌘ K' : 'Ctrl K', keep: APPLE ? '⌘ ↵' : 'Ctrl ↵', quick: APPLE ? '⌥ N' : 'Alt N' }
const variants = {}
const state = { items: [], draft: '', amount: asked.get('amount') ?? 'some', variant: asked.get('variant') ?? 'blend', look: asked.get('look') ?? 'social' }
let made = 0

const shapes = {
  pen: '<path d="M12 20h8M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  note: '<path d="M5 6.5A1.5 1.5 0 0 1 6.5 5h11A1.5 1.5 0 0 1 19 6.5V14l-5 5H6.5A1.5 1.5 0 0 1 5 17.5z"/><path d="M14 19v-5h5"/>',
  post: '<path d="M7 4h7l4 4v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M14 4v4h4M9 12.5h6M9 16h4"/>',
  grow: '<path d="M12 20v-9M12 13c0-3.5-2.3-5.5-6.5-5.5C5.5 11 7.8 13 12 13zM12 11c0-3.7 2.3-6 6.5-6 0 3.7-2.3 6-6.5 6z"/>',
  more: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="2.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  close: '<path d="m7 7 10 10M17 7 7 17"/>',
  up: '<path d="m6 14.5 6-6 6 6"/>',
  down: '<path d="m6 9.5 6 6 6-6"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>',
  right: '<path d="m9.5 6 6 6-6 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.6 2.4 3.6 5 3.6 8s-1 5.6-3.6 8c-2.6-2.4-3.6-5-3.6-8s1-5.6 3.6-8z"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  photo: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="m4 16 4.5-4.5 4 4 2.5-2.5 5 5"/><circle cx="15.5" cy="9" r="1.2"/>',
  flow: '<path d="M8 6h12M8 12h12M8 18h8M4 6h.01M4 12h.01M4 18h.01"/>',
  folder: '<path d="M4 7a1.5 1.5 0 0 1 1.5-1.5h4l2 2.5h7A1.5 1.5 0 0 1 20 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/>',
  join: '<path d="M12 3v5.5M9 6l3 3 3-3M5 12h14M12 21v-5.5M9 18l3-3 3 3"/>',
  chain: '<circle cx="6" cy="6" r="2"/><path d="M6 8v8a3 3 0 0 0 3 3h2M11 6h8M15 19h5M17.5 16.5v5"/>',
  pile: '<rect x="5" y="11" width="14" height="8.5" rx="2"/><path d="M7 8h10M9 5h6"/>',
  pin: '<path d="M9 4h6l-.8 6 2.8 3H7l2.8-3zM12 13v7"/>',
  out: '<path d="M8 16 17 7M9 7h8v8"/>',
  hash: '<path d="M9.5 5 8 19M16 5l-1.5 14M5 9.500h14.500M4.5 14.500H19"/>',
  theme: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor"/>',
}
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${shapes[name]}</svg>`
const safe = (text) => text.replace(/[&<>"]/g, (letter) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[letter])
const each = (list, show) => list.map(show).join('')
const linked = (text) => safe(text).replace(/https?:\/\/[^\s<]+/g, (address) => `<span class="link">${address.replace(/^https?:\/\//, '')}</span>`)
const itemOf = (id) => state.items.find((item) => item.id === id)
const shelfName = (id) => shelves.find((shelf) => shelf.id === id)?.name ?? '미분류'
const titleOf = (post) => (post.title.trim() ? safe(post.title) : '<span class="untitled">제목 없음</span>')
const newestFirst = (list) => [...list].sort((a, b) => b.at - a.at)
const looseNotes = () => newestFirst(state.items.filter((item) => item.kind === 'note' && !item.into))
const posts = () => newestFirst(state.items.filter((item) => item.kind === 'post'))
const startOf = (time) => new Date(time).setHours(0, 0, 0, 0)

function dayName(time) {
  const apart = Math.round((startOf(Date.now()) - startOf(time)) / DAY)
  if (apart === 0) return '오늘'
  if (apart === 1) return '어제'
  const date = new Date(time)
  const day = `${date.getMonth() + 1}월 ${date.getDate()}일`
  return date.getFullYear() === new Date().getFullYear() ? day : `${date.getFullYear()}년 ${day}`
}
const clock = (time) => new Date(time).toLocaleTimeString('ko', { hour: 'numeric', minute: '2-digit' })
const shortTime = (time) => (startOf(time) === startOf(Date.now()) ? clock(time) : dayName(time))

function fit(field) {
  field.style.height = 'auto'
  field.style.height = `${field.scrollHeight}px`
}
const fitAll = (within = document) => within.querySelectorAll('textarea').forEach(fit)

function caretToEnd(field) {
  if (!field) return
  field.focus({ preventScroll: true })
  field.setSelectionRange(field.value.length, field.value.length)
}

let undoing
let toastLeaves
function say(text, undo) {
  undoing = undo
  toast.innerHTML = `<span>${safe(text)}</span>${undo ? '<button type="button" data-do="undo">되돌리기</button>' : ''}`
  toast.dataset.shown = ''
  clearTimeout(toastLeaves)
  toastLeaves = setTimeout(() => delete toast.dataset.shown, undo ? 7000 : 3500)
}

function change(work, text) {
  const before = structuredClone(state.items)
  const result = work()
  if (text) {
    say(text, () => {
      state.items = before
      variants[state.variant].afterUndo?.()
      variants[state.variant].draw()
    })
  }
  return result
}

function addItem(more) {
  const item = { id: `made${++made}`, kind: 'note', title: '', text: '', at: Date.now(), shelf: '', open: false, from: [], into: '', ...more }
  state.items.unshift(item)
  return item
}

function growNotes(ids) {
  const notes = ids.map(itemOf)
  return change(() => {
    const post = addItem({ kind: 'post', text: notes.map((note) => note.text).join('\n\n'), from: ids })
    notes.forEach((note) => (note.into = post.id))
    return post
  }, notes.length > 1 ? `쪽지 ${notes.length}개를 글 한 편으로 묶었어요` : '쪽지로 글을 시작했어요')
}

function bringNote(post, note, text = `${post.text.trimEnd()}${post.text.trim() ? '\n\n' : ''}${note.text}`) {
  post.text = text
  post.from.push(note.id)
  note.into = post.id
}

function removeItem(id) {
  const item = itemOf(id)
  change(() => {
    state.items = state.items.filter((other) => other !== item)
    item.from.map(itemOf).forEach((note) => note && (note.into = ''))
  }, item.kind === 'post' ? '글을 휴지통으로 옮겼어요' : '쪽지를 휴지통으로 옮겼어요')
}

function publish(post) {
  if (!post.title.trim() || !post.shelf) return say(post.title.trim() ? '카테고리를 고르면 발행할 수 있어요' : '제목을 적으면 발행할 수 있어요')
  change(() => (post.open = !post.open), post.open ? '나만 보게 바꿨어요' : '블로그에 발행했어요')
}

let saved
function showSaving() {
  const signs = document.querySelectorAll('.saving')
  signs.forEach((sign) => (sign.textContent = '저장하는 중…'))
  clearTimeout(saved)
  saved = setTimeout(() => document.querySelectorAll('.saving').forEach((sign) => (sign.textContent = '저장됨')), 600)
}

function moving(work) {
  if (!document.startViewTransition || calm.matches) return work()
  document.startViewTransition(work)
}

function shelfMenu(post) {
  return `<div class="holder"><button type="button" class="soft" data-do="menu" aria-expanded="false">${icon('folder')}${safe(shelfName(post.shelf))}${icon('down')}</button>
    <div class="pop" hidden>${each([{ id: '', name: '미분류' }, ...shelves], (shelf) => `<button type="button" data-do="shelve" data-id="${post.id}" data-shelf="${shelf.id}"><span>${safe(shelf.name)}</span>${shelf.id === post.shelf ? icon('check') : ''}</button>`)}</div></div>`
}
const publishButton = (post) => `<button type="button" class="button${post.open ? '' : ' strong'}" data-do="publish" data-id="${post.id}">${post.open ? '비공개로' : '발행'}</button>`

function closeMenus(except) {
  document.querySelectorAll('.pop:not([hidden])').forEach((pop) => {
    if (pop === except) return
    pop.hidden = true
    pop.previousElementSibling?.setAttribute('aria-expanded', 'false')
  })
}

function drawFound() {
  const words = find.querySelector('input').value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const found = newestFirst(state.items.filter((item) => !item.into))
    .filter((item) => words.every((word) => `${item.title} ${item.text}`.toLowerCase().includes(word)))
    .slice(0, 8)
  const places = words.length ? [] : (variants[state.variant].places?.() ?? [])
  find.querySelector('.found').innerHTML =
    each(found, (item, at) => `<button type="button" data-do="found" data-id="${item.id}">${icon(item.kind)}<span class="line">${item.kind === 'post' ? `<b>${titleOf(item)}</b> ` : ''}<span>${safe(item.text)}</span></span><time>${shortTime(item.at)}</time></button>`) +
    (found.length ? '' : `<p class="nothing">${words.length ? '맞는 쪽지나 글이 없어요' : '아직 적은 것이 없어요'}</p>`) +
    (places.length ? `<hr>${each(places, (place) => `<button type="button" data-do="later" data-name="${place.name}">${icon(place.icon)}<span class="line">${place.name}</span></button>`)}` : '')
  find.querySelector('.found button')?.setAttribute('data-at', '')
}
function openFind() {
  closeMenus()
  find.innerHTML = `<label>${icon('search')}<input placeholder="쪽지와 글에서 찾기" aria-label="찾을 말" autocomplete="off"></label><div class="found"></div>`
  drawFound()
  find.showModal()
}
function moveFound(step) {
  const rows = [...find.querySelectorAll('.found button')]
  const at = rows.findIndex((row) => row.hasAttribute('data-at'))
  rows[at]?.removeAttribute('data-at')
  const next = rows[(at + step + rows.length) % rows.length]
  next?.setAttribute('data-at', '')
  next?.scrollIntoView({ block: 'nearest' })
}

function openQuick() {
  if (!quick.hidden) return quick.querySelector('textarea').focus()
  quick.innerHTML = `<header>${icon('note')}<b>빠른 쪽지</b><button type="button" class="round" data-do="quick-close" aria-label="닫기">${icon('close')}</button></header>
    <textarea rows="3" placeholder="하던 일은 그대로 두고 적어 두세요" aria-label="빠른 쪽지"></textarea>
    <footer><kbd>${KEY.keep}</kbd><button type="button" class="button strong" data-do="quick-keep">적어 두기</button></footer>`
  quick.hidden = false
  quick.querySelector('textarea').focus()
}
function keepQuick() {
  const text = quick.querySelector('textarea').value.trim()
  quick.hidden = true
  if (!text) return
  change(() => addItem({ text }), '쪽지를 적어 뒀어요')
  variants[state.variant].noteCame?.()
}

const acts = {
  undo: () => {
    undoing?.()
    delete toast.dataset.shown
  },
  find: openFind,
  found: ({ id }) => {
    find.close()
    variants[state.variant].open(id)
  },
  later: ({ name }) => {
    find.open && find.close()
    say(`${name}: 이 시안에는 없어요`)
  },
  menu: (_, button) => {
    const pop = button.nextElementSibling
    closeMenus(pop)
    pop.hidden = !pop.hidden
    button.setAttribute('aria-expanded', String(!pop.hidden))
  },
  shelve: ({ id, shelf }) => {
    itemOf(id).shelf = shelf
    variants[state.variant].draw()
  },
  publish: ({ id }) => {
    publish(itemOf(id))
    variants[state.variant].draw()
  },
  quick: openQuick,
  'quick-close': () => (quick.hidden = true),
  'quick-keep': keepQuick,
  look: ({ look }) => {
    state.look = look
    variants[state.variant].draw()
    drawSwitch()
    remember()
  },
  theme: () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
    remember()
  },
  amount: ({ amount }) => {
    state.amount = amount
    state.items = sampleItems(amount)
    state.draft = ''
    show(state.variant)
  },
  turn: ({ step }) => {
    const names = Object.keys(variants)
    show(names[(names.indexOf(state.variant) + Number(step) + names.length) % names.length])
  },
}

function remember() {
  history.replaceState(null, '', `?${new URLSearchParams({ variant: state.variant, amount: state.amount, look: state.look, theme: root.dataset.theme })}`)
}

function drawSwitch() {
  const amounts = { some: '보통', none: '처음', many: '아주 많음' }
  bar.innerHTML = `<button type="button" data-do="turn" data-step="-1" aria-label="앞 시안">${icon('left')}</button><b>${variants[state.variant].name}</b><button type="button" data-do="turn" data-step="1" aria-label="다음 시안">${icon('right')}</button>
    <span class="amounts">${each(Object.entries(amounts), ([amount, name]) => `<button type="button" data-do="amount" data-amount="${amount}" aria-pressed="${amount === state.amount}">${name}</button>`)}</span>
    ${variants[state.variant].looks ? `<span class="amounts">${each(Object.entries(variants[state.variant].looks), ([look, name]) => `<button type="button" data-do="look" data-look="${look}" aria-pressed="${look === state.look}">${name}</button>`)}</span>` : ''}
    <button type="button" data-do="theme" aria-label="밝기 바꾸기">${icon('theme')}</button>`
}

function show(name) {
  state.variant = name in variants ? name : 'blend'
  quick.hidden = true
  app.className = state.variant
  variants[state.variant].begin?.()
  variants[state.variant].draw()
  scrollTo(0, 0)
  drawSwitch()
  remember()
  variants[state.variant].ready?.()
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-do]')
  if (!event.target.closest('.holder')) closeMenus()
  if (event.target === find) find.close()
  if (!button) return
  const act = variants[state.variant].acts?.[button.dataset.do] ?? acts[button.dataset.do]
  act?.(button.dataset, button, event)
})

document.addEventListener('input', (event) => {
  const field = event.target
  if (field.tagName === 'TEXTAREA') fit(field)
  if (find.contains(field)) return drawFound()
  if (field.dataset.edit) {
    const item = itemOf(field.dataset.id)
    item[field.dataset.edit] = field.value
    showSaving()
    variants[state.variant].edited?.(item, field)
  }
  variants[state.variant].typed?.(field)
})

document.addEventListener('keydown', (event) => {
  if (event.isComposing) return
  const command = event.metaKey || event.ctrlKey
  const inField = event.target.closest('input, textarea')
  if (command && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    return find.open ? find.close() : openFind()
  }
  if (find.open) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      moveFound(event.key === 'ArrowDown' ? 1 : -1)
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      find.querySelector('[data-at]')?.click()
    }
    return
  }
  if (event.altKey && event.code === 'KeyN') {
    event.preventDefault()
    return openQuick()
  }
  if (!quick.hidden && quick.contains(event.target)) {
    if (event.key === 'Escape') quick.hidden = true
    if (command && event.key === 'Enter') keepQuick()
    return
  }
  if (event.key === 'Escape') closeMenus()
  if (inField?.dataset.edit === 'title' && event.key === 'Enter') {
    event.preventDefault()
    return document.querySelector(`textarea[data-edit="text"][data-id="${inField.dataset.id}"]`)?.focus()
  }
  if (!inField && !command && !event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return acts.turn({ step: event.key === 'ArrowLeft' ? -1 : 1 })
  variants[state.variant].keyed?.(event, command)
})

let widthWas = innerWidth
addEventListener('resize', () => {
  if (innerWidth === widthWas) return
  widthWas = innerWidth
  fitAll()
})
