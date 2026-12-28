const START = { only: 'all', shelf: '', tag: '', day: 0, month: 0, shown: 24, writing: '', editing: '', adding: '', panel: true, words: '', menu: false, spread: false }
const blend = { ...START, drafts: [''], pile: [], open: false }
const FACE = '../../apps/server/static/covers/lake.jpg'
const TAG = /(^|\s)#([\p{L}\d_]+)/gu
const SHORT = 40

const tagsOf = (item) => [item.text, ...(item.chain ?? []).map((part) => part.text)].flatMap((text) => [...text.matchAll(TAG)].map((found) => found[2]))
const marked = (text) => linked(text).replace(TAG, (_, before, tag) => `${before}<button type="button" class="tag" data-do="tag" data-tag="${tag}">#${tag}</button>`)
const bare = (text) => text.replace(TAG, '$1').replace(/[ \t]+\n/g, '\n').trim()
const wholeNote = (note) => [note.text, ...(note.chain ?? []).map((part) => part.text)].map(bare).filter(Boolean).join('\n\n')
const minutesOf = (text) => Math.max(1, Math.round(text.length / 500))

function ago(time) {
  const minutes = Math.floor((Date.now() - time) / 60000)
  if (minutes < 1) return '방금'
  if (minutes < 60) return `${minutes}분`
  if (minutes < 1440) return `${Math.floor(minutes / 60)}시간`
  return minutes < 10080 ? `${Math.floor(minutes / 1440)}일` : dayName(time)
}

const rootOf = (post) => itemOf(post.from[0])
function restOf(post) {
  const seeds = post.from.map(itemOf).filter(Boolean).map(wholeNote)
  return seeds.reduce((text, seed) => text.replace(seed, ''), post.text).trim()
}
const attached = (post) => `<button type="button" class="b-post" data-do="open" data-id="${post.id}">
    <span><b>${titleOf(post)}</b><span class="excerpt">${safe(restOf(post)) || '<span class="untitled">이어서 써 보세요</span>'}</span></span>
    <span class="b-facts">${post.open ? `${icon('globe')}블로그 공개` : `${icon('pen')}쓰는 중`} · ${safe(shelfName(post.shelf))} · ${minutesOf(post.text)}분${post.from.length > 1 ? ` · 쪽지 ${post.from.length}개` : ''}</span>
  </button>`

function streamItems() {
  const wanted = {
    all: () => true,
    note: (item) => item.kind === 'note',
    post: (item) => item.kind === 'post',
    photo: (item) => item.picture,
  }[blend.only]
  return newestFirst(state.items.filter((item) => !item.into))
    .filter(wanted)
    .filter((item) => !blend.shelf || item.shelf === blend.shelf)
    .filter((item) => !blend.tag || tagsOf(item).includes(blend.tag))
    .filter((item) => !blend.day || startOf(item.at) === blend.day)
    .sort((a, b) => !!b.pinned - !!a.pinned)
}

const words = (note, text, at) =>
  blend.editing === `${note.id}:${at}`
    ? `<textarea class="b-text editing" rows="1" data-part="${at}" data-id="${note.id}" aria-label="쪽지 고치기">${safe(text)}</textarea>`
    : `<div class="b-text" data-big="${bare(text).length <= SHORT && !note.picture && !note.chain?.length}" data-do="edit" data-id="${note.id}" data-at="${at}">${marked(text)}</div>`

function noteActions(note) {
  const piled = blend.pile.includes(note.id)
  return `<footer class="b-acts">
      <button type="button" class="soft" data-do="add" data-id="${note.id}" title="이어 적기">${icon('chain')}<span>이어 적기</span></button>
      <button type="button" class="soft" data-do="pile" data-id="${note.id}" aria-pressed="${piled}" title="${piled ? '모음에서 빼기' : '모으기'}">${icon('pile')}<span>${piled ? '모았어요' : '모으기'}</span></button>
      <button type="button" class="soft go" data-do="grow" data-id="${note.id}">${icon('grow')}<span>글로 키우기</span></button>
    </footer>`
}
const itemMenu = (item) => `<div class="holder"><button type="button" class="round" data-do="menu" aria-expanded="false" aria-label="더 보기">${icon('more')}</button><div class="pop end" hidden>
    <button type="button" data-do="pin" data-id="${item.id}">${icon('pin')}<span>${item.pinned ? '고정 풀기' : '맨 위에 고정'}</span></button>
    <button type="button" data-do="later" data-name="Threads로 나르기">${icon('out')}<span>Threads로 나르기</span></button>
    <button type="button" data-do="remove" data-id="${item.id}">${icon('trash')}<span>지우기</span></button></div></div>`

function noteBody(note) {
  const parts = note.chain ?? []
  return `${words(note, note.text, 0)}${note.picture ? `<img class="b-photo" src="${note.picture}" alt="">` : ''}
    ${each(parts, (part, at) => `<div class="b-next"><i></i>${words(note, part.text, at + 1)}</div>`)}
    ${blend.adding === note.id ? `<div class="b-next"><i></i><textarea class="b-text" rows="1" data-adding data-id="${note.id}" placeholder="이어서 적기" aria-label="이어서 적기"></textarea><button type="button" class="button strong" data-do="added">적기</button></div>` : ''}`
}

function streamItem(item) {
  const root = item.kind === 'post' ? rootOf(item) : item
  const lead = item.kind === 'post' && root ? `<div class="b-text" data-big="false">${marked(wholeNote(root))}</div>` : ''
  return `<li class="b-item" data-item="${item.id}" data-kind="${item.kind}">
    <div class="b-gutter"><img src="${FACE}" alt=""></div>
    <div class="b-body">
      ${item.pinned ? `<p class="b-pin">${icon('pin')}고정됨</p>` : ''}
      <header><b class="b-name">broco</b><time title="${dayName(item.at)} ${clock(item.at)}"><span class="ago">${ago(item.at)}</span><span class="at">${clock(item.at)}</span></time><span class="space"></span>${itemMenu(item)}</header>
      ${item.kind === 'post' ? lead + attached(item) : noteBody(item) + noteActions(item)}
    </div></li>`
}

function streamList() {
  const items = streamItems()
  if (!items.length) return `<p class="b-none">${state.items.length ? '여기에 맞는 것이 아직 없어요' : '한 줄이면 됩니다. 제목도 카테고리도 나중에 정하세요.'}</p>`
  const some = items.slice(0, blend.shown)
  const further = items.length > blend.shown ? '<div data-further></div>' : ''
  if (blend.only === 'photo') return `<ul class="b-grid">${each(some, (item) => `<li><button type="button" data-do="reveal" data-id="${item.id}"><img src="${item.picture}" alt="${safe(bare(item.text))}"></button></li>`)}</ul>${further}`
  const days = Map.groupBy(some, (item) => (item.pinned ? 0 : startOf(item.at)))
  return each([...days], ([day, list]) => `<section class="b-day"><h2>${day ? dayName(day) : '고정됨'}${day ? `<small>${new Date(day).toLocaleDateString('ko', { weekday: 'long' })}</small>` : ''}</h2><ol>${each(list, streamItem)}</ol></section>`) + further
}

const composer = () => `<section class="b-compose" aria-label="쪽지 적기"${blend.open || blend.drafts.some(Boolean) ? ' data-open' : ''}>
    ${each(blend.drafts, (draft, at) => `<div class="b-line"><div class="b-gutter"><img src="${FACE}" alt=""></div><textarea rows="1" data-draft="${at}" placeholder="${at ? '이어서 적기' : '지금 떠오른 것은?'}" aria-label="${at ? '이어서 적기' : '새 쪽지'}">${safe(draft)}</textarea>${at ? `<button type="button" class="round" data-do="undraft" data-at="${at}" aria-label="이 줄 빼기">${icon('close')}</button>` : ''}</div>`)}
    <button type="button" class="b-more" data-do="more-draft"${blend.drafts.at(-1).trim() ? '' : ' hidden'}><img src="${FACE}" alt="">이어서 적기</button>
    <footer><button type="button" class="round" data-do="later" data-name="그림 넣기" aria-label="그림 넣기">${icon('photo')}</button><button type="button" class="round" data-do="hash" aria-label="태그 넣기">${icon('hash')}</button>
      <button type="button" class="soft" data-do="start-post">${icon('post')}글로 쓰기</button><span class="space"></span><kbd>${KEY.keep}</kbd><button type="button" class="button strong" data-do="keep"${blend.drafts.some((draft) => draft.trim()) ? '' : ' disabled'}>적어 두기</button></footer>
  </section>`

function calendar() {
  const first = new Date()
  first.setDate(1)
  first.setHours(0, 0, 0, 0)
  first.setMonth(first.getMonth() + blend.month)
  const counts = new Map()
  state.items.forEach((item) => counts.set(startOf(item.at), (counts.get(startOf(item.at)) ?? 0) + 1))
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const days = Array.from({ length: last }, (_, at) => new Date(first.getFullYear(), first.getMonth(), at + 1).getTime())
  return `<section class="b-cal"><header><h2>${first.getFullYear()}년 ${first.getMonth() + 1}월</h2><button type="button" class="round" data-do="month" data-step="-1" aria-label="앞 달">${icon('left')}</button><button type="button" class="round" data-do="month" data-step="1" aria-label="다음 달"${blend.month < 0 ? '' : ' disabled'}>${icon('right')}</button></header>
    <div class="b-dates">${each([...'일월화수목금토'], (name) => `<span>${name}</span>`)}${'<i></i>'.repeat(first.getDay())}${each(days, (day) => {
      const count = counts.get(day) ?? 0
      return `<button type="button" data-do="date" data-day="${day}" data-much="${Math.min(count, 3)}"${count ? '' : ' disabled'} aria-pressed="${blend.day === day}"${day === startOf(Date.now()) ? ' data-today' : ''} aria-label="${dayName(day)}, ${count}개">${new Date(day).getDate()}</button>`
    })}</div></section>`
}

function aside() {
  const today = new Date()
  const back = state.items.find((item) => {
    const date = new Date(item.at)
    return date.getFullYear() < today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate()
  })
  const going = posts().filter((post) => !post.open).slice(0, 3)
  return `<aside class="b-aside" aria-label="한눈에">${calendar()}
    ${going.length ? `<section><h2>쓰다 만 글</h2>${each(going, (post) => `<button type="button" class="b-going" data-do="open" data-id="${post.id}"><b>${titleOf(post)}</b><time>${ago(post.at)}</time></button>`)}</section>` : ''}
    ${back ? `<section class="b-back"><h2>${today.getFullYear() - new Date(back.at).getFullYear()}년 전 오늘</h2><p>${marked(back.text)}</p>${back.into ? '' : `<button type="button" class="soft go" data-do="again" data-id="${back.id}">${icon('chain')}이어서 적기</button>`}</section>` : ''}
  </aside>`
}

function sideMenu() {
  const now = (on) => (on ? ' aria-current="page"' : '')
  const row = (name, sign, more, count = '') => `<button type="button" class="s-row" ${more}>${icon(sign)}<span>${name}</span><small>${count}</small></button>`
  const tags = new Map()
  state.items.filter((item) => !item.into).flatMap((item) => [...new Set(tagsOf(item))]).forEach((tag) => tags.set(tag, (tags.get(tag) ?? 0) + 1))
  const plain = !blend.shelf && !blend.tag
  return `<div class="s-veil" data-do="side"></div><aside class="s-side" aria-label="메뉴">
    <div class="s-who"><span class="s-mark">${icon('pen')}</span><b>Artisan</b></div>
    ${row('흐름', 'flow', `data-do="home"${now(plain)}`)}${row('찾기', 'search', 'data-do="find"', `<kbd>${KEY.find}</kbd>`)}${row('내 블로그', 'globe', 'data-do="later" data-name="내 블로그"')}
    <h2>글 카테고리</h2>${each(shelves, (shelf) => row(shelf.name, 'folder', `data-do="shelf" data-shelf="${shelf.id}"${now(blend.shelf === shelf.id)}`, state.items.filter((item) => item.shelf === shelf.id).length || ''))}
    ${tags.size ? `<h2>쪽지 태그</h2>${each([...tags].sort((a, b) => b[1] - a[1]), ([tag, count]) => row(tag, 'hash', `data-do="tag" data-tag="${tag}"${now(blend.tag === tag)}`, count))}` : ''}
    <span class="space"></span>${row('설정', 'gear', 'data-do="later" data-name="설정"')}</aside>`
}

function pileView() {
  const notes = blend.pile.map(itemOf)
  if (!notes.length) return ''
  return `<section class="b-pile" aria-label="모은 쪽지"${blend.spread ? ' data-spread' : ''}>
    ${blend.spread ? `<ol>${each(notes, (note, at) => `<li><p>${linked(bare(note.text))}</p><button type="button" class="round" data-do="move" data-id="${note.id}" data-step="-1" aria-label="위로"${at ? '' : ' disabled'}>${icon('up')}</button><button type="button" class="round" data-do="move" data-id="${note.id}" data-step="1" aria-label="아래로"${at < notes.length - 1 ? '' : ' disabled'}>${icon('down')}</button><button type="button" class="round" data-do="pile" data-id="${note.id}" aria-label="빼기">${icon('close')}</button></li>`)}</ol>` : ''}
    <footer><button type="button" class="b-stack" data-do="spread" aria-expanded="${blend.spread}">${icon('pile')}<b>모은 쪽지 ${notes.length}개</b>${icon(blend.spread ? 'down' : 'up')}</button><button type="button" class="button strong" data-do="tie">글로 묶기</button></footer></section>`
}

function homeView() {
  const tabs = { all: '모두', note: '쪽지', post: '글', photo: '사진' }
  const chosen = blend.shelf ? shelfName(blend.shelf) : blend.tag ? `#${blend.tag}` : ''
  return `${sideMenu()}
    <div class="s-top"><button type="button" class="round" data-do="side" aria-label="메뉴 열기">${icon('menu')}</button><b>Artisan</b><button type="button" class="round" data-do="find" aria-label="찾기">${icon('search')}</button></div>
    <main class="b-main">${chosen ? `<h1>${safe(chosen)}</h1>` : composer()}
      <nav class="b-tabs" aria-label="보기">${chosen ? '' : each(Object.entries(tabs), ([only, name]) => `<button type="button" data-do="only" data-only="${only}" aria-pressed="${blend.only === only}">${name}</button>`)}${blend.day ? `<button type="button" class="b-chip" data-do="date" data-day="${blend.day}">${dayName(blend.day)}${icon('close')}</button>` : ''}</nav>
      <div class="b-list">${streamList()}</div></main>
    ${aside()}${pileView()}
    <nav class="b-dock" aria-label="빠른 이동"><button type="button" data-do="home" aria-label="흐름">${icon('flow')}</button><button type="button" data-do="find" aria-label="찾기">${icon('search')}</button><button type="button" class="b-jot" data-do="jot" aria-label="쪽지 적기">${icon('plus')}</button><button type="button" data-do="only" data-only="post" aria-label="글">${icon('post')}</button><button type="button" data-do="side" aria-label="메뉴">${icon('menu')}</button></nav>`
}

function looseList(post) {
  const asked = blend.words.trim().toLowerCase()
  const loose = looseNotes().filter((note) => wholeNote(note).toLowerCase().includes(asked) || tagsOf(note).some((tag) => `#${tag}`.includes(asked))).slice(0, 40)
  return `${post.from.length && !asked ? `<h3>이 글에 쓴 쪽지</h3><ul class="used">${each(post.from.map(itemOf).filter(Boolean), (note) => `<li><p>${linked(bare(note.text))}</p><time>${ago(note.at)}</time></li>`)}</ul><h3>다른 쪽지</h3>` : ''}
    ${loose.length ? `<ul>${each(loose, (note) => `<li draggable="true" data-loose="${note.id}"><p>${marked(note.text)}</p><time>${ago(note.at)}${note.chain?.length ? ` · 이어 적음 ${note.chain.length}` : ''}</time><button type="button" class="soft go" data-do="put" data-id="${note.id}">${icon('plus')}넣기</button></li>`)}</ul>` : `<p class="nothing">${asked ? '맞는 쪽지가 없어요' : '남은 쪽지가 없어요'}</p>`}`
}
function writeView() {
  const post = itemOf(blend.writing)
  return `<main class="b-write">
      <div class="b-bar"><nav class="crumbs" aria-label="위치"><button type="button" class="soft" data-do="back">흐름</button><span>/</span><b class="b-crumb">${titleOf(post)}</b></nav><span class="space"></span><span class="saving">저장됨</span><button type="button" class="soft b-toggle" data-do="panel" aria-pressed="${blend.panel}">${icon('note')}쪽지</button>${publishButton(post)}</div>
      <div class="b-sheet"><div class="s-facts">${shelfMenu(post)}<time>${dayName(post.at)}</time></div>
        <textarea class="headline" rows="1" data-edit="title" data-id="${post.id}" placeholder="제목" aria-label="제목">${safe(post.title)}</textarea>
        <textarea class="prose" rows="10" data-edit="text" data-id="${post.id}" placeholder="쪽지를 끌어다 놓거나 바로 적어 보세요" aria-label="내용">${safe(post.text)}</textarea></div></main>
    <aside class="b-panel" aria-label="쪽지"><header><h2>쪽지</h2><button type="button" class="round" data-do="panel" aria-label="쪽지 닫기">${icon('close')}</button></header>
      <label class="d-find">${icon('search')}<input data-loose-words value="${safe(blend.words)}" placeholder="쪽지에서 찾기" aria-label="쪽지에서 찾기"></label><div class="b-loose">${looseList(post)}</div></aside>`
}

function putLoose(id, at) {
  const field = app.querySelector('.prose')
  const spot = at ?? (document.activeElement === field ? field.selectionStart : field.value.length)
  const before = field.value.slice(0, spot).trimEnd()
  const after = field.value.slice(spot).trimStart()
  const seed = wholeNote(itemOf(id))
  const end = (before ? before.length + 2 : 0) + seed.length
  change(() => bringNote(itemOf(blend.writing), itemOf(id), [before, seed, after].filter(Boolean).join('\n\n')), '쪽지를 글에 넣었어요')
  field.value = itemOf(blend.writing).text
  fit(field)
  field.focus({ preventScroll: true })
  field.setSelectionRange(end, end)
  app.querySelector('.b-loose').innerHTML = looseList(itemOf(blend.writing))
}

const redraw = () => variants.blend.draw()
const inPart = (note, at, text) => (Number(at) ? (note.chain[at - 1].text = text) : (note.text = text))

variants.blend = {
  name: '라 · 합친 안',
  looks: { social: 'SNS처럼', quiet: '차분하게' },
  begin: () => Object.assign(blend, START, { drafts: [''], pile: [], open: false, panel: innerWidth > 960 }),
  draw() {
    app.innerHTML = blend.writing ? writeView() : homeView()
    app.dataset.look = state.look
    app.toggleAttribute('data-menu', blend.menu)
    app.toggleAttribute('data-writing', !!blend.writing)
    app.toggleAttribute('data-panel', !!blend.writing && blend.panel)
    fitAll(app)
  },
  open(id) {
    const item = itemOf(id)
    if (item.kind === 'note') return this.acts.reveal({ id })
    const from = app.querySelector(`[data-item="${id}"] :is(.b-post, .b-text)`)
    if (!blend.writing) blend.scroll = scrollY
    if (from) from.style.viewTransitionName = 'growing'
    moving(() => {
      Object.assign(blend, { writing: id, menu: false, words: '', spread: false })
      this.draw()
      app.querySelector('.b-sheet').style.viewTransitionName = 'growing'
      scrollTo(0, 0)
      caretToEnd(app.querySelector(item.title ? '.prose' : '.headline'))
    })
  },
  afterUndo() {
    blend.pile = blend.pile.filter((id) => itemOf(id) && !itemOf(id).into)
    if (!itemOf(blend.writing)) blend.writing = ''
  },
  noteCame() {
    if (blend.writing) app.querySelector('.b-loose').innerHTML = looseList(itemOf(blend.writing))
    else this.draw()
  },
  edited(item, field) {
    if (field.dataset.edit === 'title') app.querySelector('.b-crumb').innerHTML = titleOf(item)
  },
  typed(field) {
    if (field.dataset.draft) {
      blend.drafts[field.dataset.draft] = field.value
      app.querySelector('[data-do="keep"]').disabled = !blend.drafts.some((draft) => draft.trim())
      app.querySelector('.b-more').hidden = !blend.drafts.at(-1).trim()
    }
    if (field.dataset.part) inPart(itemOf(field.dataset.id), field.dataset.part, field.value)
    if (field.matches('[data-loose-words]')) {
      blend.words = field.value
      app.querySelector('.b-loose').innerHTML = looseList(itemOf(blend.writing))
    }
  },
  keyed(event, command) {
    const field = event.target
    if (command && event.key === 'Enter') {
      if (field.dataset.draft) this.acts.keep()
      else if (field.matches('[data-adding]')) this.acts.added()
      else if (field.dataset.part) this.acts.done()
      return
    }
    if (event.key === 'Backspace' && Number(field.dataset.draft) && !field.value) {
      event.preventDefault()
      return this.acts.undraft({ at: field.dataset.draft })
    }
    if (event.key === 'Escape') {
      if (field.dataset.part) return this.acts.done()
      if (blend.adding) return this.acts.done()
      if (field.dataset.draft) return field.blur()
      if (blend.writing) return this.acts.back()
    }
    if (!field.closest?.('input, textarea') && !blend.writing && !command && !event.altKey && event.code === 'KeyN') {
      event.preventDefault()
      this.acts.jot()
    }
  },
  acts: {
    keep() {
      const lines = blend.drafts.map((draft) => draft.trim()).filter(Boolean)
      if (!lines.length) return
      Object.assign(blend, { drafts: [''], open: true, day: 0, only: blend.only === 'note' ? 'note' : 'all' })
      const [text, ...rest] = lines
      const note = change(() => addItem({ text, chain: rest.map((line) => ({ text: line })) }))
      redraw()
      app.querySelector(`[data-item="${note.id}"]`)?.classList.add('came')
      app.querySelector('[data-draft]').focus({ preventScroll: true })
    },
    'more-draft'() {
      blend.drafts.push('')
      redraw()
      app.querySelector('.b-line:last-of-type textarea').focus()
    },
    undraft({ at }) {
      blend.drafts.splice(Number(at), 1)
      redraw()
      caretToEnd(app.querySelector(`[data-draft="${Number(at) - 1}"]`))
    },
    hash() {
      const field = app.querySelector('.b-line:last-of-type textarea')
      field.value = `${field.value}${field.value && !/\s$/.test(field.value) ? ' ' : ''}#`
      caretToEnd(field)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    },
    'start-post'() {
      const text = blend.drafts.map((draft) => draft.trim()).filter(Boolean).join('\n\n')
      Object.assign(blend, { drafts: [''], open: false })
      variants.blend.open(change(() => addItem({ kind: 'post', text: bare(text) })).id)
    },
    jot() {
      if (blend.shelf || blend.tag || blend.writing) Object.assign(blend, { shelf: '', tag: '', writing: '' })
      Object.assign(blend, { open: true, menu: false })
      redraw()
      scrollTo(0, 0)
      caretToEnd(app.querySelector('[data-draft]'))
    },
    edit({ id, at }, _, event) {
      if (event.target.closest('.tag') || getSelection().toString()) return
      Object.assign(blend, { editing: `${id}:${at}`, adding: '' })
      redraw()
      caretToEnd(app.querySelector('.editing'))
    },
    done() {
      Object.assign(blend, { editing: '', adding: '' })
      redraw()
    },
    add({ id }) {
      Object.assign(blend, { adding: blend.adding === id ? '' : id, editing: '' })
      redraw()
      app.querySelector('[data-adding]')?.focus()
    },
    added() {
      const field = app.querySelector('[data-adding]')
      const text = field.value.trim()
      const id = field.dataset.id
      blend.adding = ''
      if (text) change(() => (itemOf(id).chain = [...(itemOf(id).chain ?? []), { text }]))
      redraw()
    },
    again({ id }) {
      const old = itemOf(id)
      Object.assign(blend, { drafts: [bare(old.text), ''], open: true })
      redraw()
      scrollTo(0, 0)
      app.querySelector('.b-line:last-of-type textarea').focus()
    },
    pin({ id }) {
      itemOf(id).pinned = !itemOf(id).pinned
      redraw()
    },
    pile({ id }) {
      blend.pile = blend.pile.includes(id) ? blend.pile.filter((other) => other !== id) : [...blend.pile, id]
      if (!blend.pile.length) blend.spread = false
      redraw()
    },
    spread() {
      blend.spread = !blend.spread
      redraw()
    },
    move({ id, step }) {
      const at = blend.pile.indexOf(id)
      blend.pile.splice(at, 1)
      blend.pile.splice(at + Number(step), 0, id)
      redraw()
    },
    grow({ id }) {
      const from = app.querySelector(`[data-item="${id}"]`)
      const post = growNotes([id])
      post.text = wholeNote(itemOf(id))
      if (from) from.dataset.item = post.id
      variants.blend.open(post.id)
    },
    tie() {
      const post = growNotes(blend.pile)
      post.text = blend.pile.map(itemOf).map(wholeNote).join('\n\n')
      blend.pile = []
      variants.blend.open(post.id)
    },
    put: ({ id }) => putLoose(id),
    panel() {
      blend.panel = !blend.panel
      app.toggleAttribute('data-panel', blend.panel)
      app.querySelector('.b-toggle').setAttribute('aria-pressed', String(blend.panel))
      fitAll(app)
    },
    open: ({ id }) => variants.blend.open(id),
    reveal({ id }) {
      Object.assign(blend, START, { shown: Math.max(24, newestFirst(state.items.filter((item) => !item.into)).findIndex((item) => item.id === id) + 8), panel: blend.panel })
      redraw()
      const found = app.querySelector(`[data-item="${id}"]`)
      found?.scrollIntoView({ block: 'center' })
      found?.classList.add('found-here')
    },
    back() {
      const id = blend.writing
      const item = itemOf(id)
      if (item && !item.text.trim() && !item.title.trim()) removeItem(id)
      moving(() => {
        blend.writing = ''
        redraw()
        const to = app.querySelector(`[data-item="${id}"] .b-post`)
        if (to) to.style.viewTransitionName = 'growing'
        scrollTo(0, blend.scroll ?? 0)
      })
    },
    remove({ id }) {
      removeItem(id)
      blend.pile = blend.pile.filter((other) => other !== id)
      redraw()
    },
    only({ only }) {
      Object.assign(blend, { only, shown: 24, shelf: '', tag: '' })
      redraw()
    },
    home() {
      Object.assign(blend, START, { panel: blend.panel })
      redraw()
      scrollTo(0, 0)
    },
    shelf({ shelf }) {
      Object.assign(blend, START, { shelf, panel: blend.panel })
      redraw()
      scrollTo(0, 0)
    },
    tag({ tag }) {
      Object.assign(blend, START, { tag, panel: blend.panel })
      redraw()
      scrollTo(0, 0)
    },
    date({ day }) {
      Object.assign(blend, { day: blend.day === Number(day) ? 0 : Number(day), shown: 24, shelf: '', tag: '', only: 'all' })
      redraw()
    },
    month({ step }) {
      blend.month += Number(step)
      app.querySelector('.b-cal').outerHTML = calendar()
    },
    side() {
      blend.menu = !blend.menu
      app.toggleAttribute('data-menu', blend.menu)
    },
  },
}

document.addEventListener('focusin', (event) => {
  if (state.variant !== 'blend' || !event.target.dataset.draft) return
  blend.open = true
  event.target.closest('.b-compose').dataset.open = ''
})
document.addEventListener('click', (event) => {
  if (state.variant !== 'blend') return
  const compose = app.querySelector('.b-compose')
  if (compose && !compose.contains(event.target) && !compose.contains(document.activeElement) && !blend.drafts.some((draft) => draft.trim())) {
    blend.open = false
    delete compose.dataset.open
  }
})
document.addEventListener('focusout', (event) => {
  if (state.variant !== 'blend' || !event.target.classList.contains('editing')) return
  const field = event.target
  setTimeout(() => {
    if (!field.isConnected || document.activeElement === field) return
    blend.editing = ''
    const note = itemOf(field.dataset.id)
    const at = Number(field.dataset.part)
    field.outerHTML = words(note, at ? note.chain[at - 1].text : note.text, at)
  }, 200)
})

let loose = ''
document.addEventListener('dragstart', (event) => {
  const from = event.target.closest?.('[data-loose]')
  if (!from) return
  loose = from.dataset.loose
  event.dataTransfer.effectAllowed = 'copyMove'
  event.dataTransfer.setData('text/plain', wholeNote(itemOf(loose)))
  from.classList.add('carried')
})
document.addEventListener('dragover', (event) => {
  if (!loose || !event.target.closest?.('.b-write')) return
  event.preventDefault()
  app.querySelector('.b-sheet').dataset.over = ''
})
document.addEventListener('dragend', () => {
  loose = ''
  document.querySelector('.carried')?.classList.remove('carried')
  delete app.querySelector('.b-sheet')?.dataset.over
})
document.addEventListener('drop', (event) => {
  if (!loose || !event.target.closest('.b-write')) return
  event.preventDefault()
  delete app.querySelector('.b-sheet').dataset.over
  const field = app.querySelector('.prose')
  const spot = document.caretPositionFromPoint?.(event.clientX, event.clientY)
  putLoose(loose, spot?.offsetNode === field ? spot.offset : field.value.length)
})
addEventListener('scroll', () => {
  const further = state.variant === 'blend' && app.querySelector('[data-further]')
  if (!further || blend.editing || blend.adding || further.getBoundingClientRect().top > innerHeight + 800) return
  blend.shown += 24
  app.querySelector('.b-list').innerHTML = streamList()
}, { passive: true })
