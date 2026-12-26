const stream = { only: 'all', shelf: '', writing: '', shown: 30, menu: false }

const streamDraft = () => `<section class="compose" aria-label="쪽지 적기">
    <textarea rows="1" data-draft placeholder="지금 떠오른 것을 적어 두세요" aria-label="새 쪽지">${safe(state.draft)}</textarea>
    <footer><button type="button" class="round" data-do="later" data-name="그림 넣기" aria-label="그림 넣기">${icon('photo')}</button>
      <button type="button" class="soft" data-do="start-post">${icon('post')}글로 바로 쓰기</button><span class="space"></span>
      <kbd>${KEY.keep}</kbd><button type="button" class="button strong" data-do="keep"${state.draft.trim() ? '' : ' disabled'}>적어 두기</button></footer>
  </section>`

const streamNote = (note) => `<li class="moment note" data-item="${note.id}">
    <button type="button" class="words" data-do="open" data-id="${note.id}">${linked(note.text)}</button>
    <footer><time>${clock(note.at)}</time><span class="space"></span>
      <button type="button" class="soft go" data-do="grow" data-id="${note.id}">${icon('grow')}글로 키우기</button>
      <button type="button" class="soft" data-do="remove" data-id="${note.id}" aria-label="쪽지 지우기">${icon('trash')}</button></footer>
  </li>`

const streamPost = (post) => `<li class="moment post" data-item="${post.id}"><button type="button" data-do="open" data-id="${post.id}">
    <h3>${titleOf(post)}</h3><p>${safe(post.text)}</p>
    <span class="facts">${icon('post')}${safe(shelfName(post.shelf))}${post.open ? ' · 블로그 공개' : ''}${post.from.length ? ` · 쪽지 ${post.from.length}개에서 시작` : ''}<time>${clock(post.at)}</time></span>
  </button></li>`

function streamDays() {
  const items = newestFirst(state.items.filter((item) => !item.into))
    .filter((item) => stream.only === 'all' || item.kind === stream.only)
    .filter((item) => !stream.shelf || item.shelf === stream.shelf)
  const days = Map.groupBy(items.slice(0, stream.shown), (item) => startOf(item.at))
  if (!items.length) return `<div class="first"><p>${state.items.length ? '여기에 맞는 것이 아직 없어요' : '한 줄이면 됩니다. 제목도 카테고리도 나중에 정하세요.'}</p></div>`
  return (
    each([...days], ([day, list]) => `<section class="day"><h2>${dayName(day)}<small>${new Date(day).toLocaleDateString('ko', { weekday: 'long' })}</small></h2><ol>${each(list, (item) => (item.kind === 'note' ? streamNote(item) : streamPost(item)))}</ol></section>`) +
    (items.length > stream.shown ? '<div class="further" data-further></div>' : '')
  )
}

function streamSide() {
  const row = (name, sign, more, count = '') => `<button type="button" class="s-row" ${more}>${icon(sign)}<span>${name}</span><small>${count}</small></button>`
  const now = (on) => (on ? ' aria-current="page"' : '')
  return `<div class="s-veil" data-do="side"></div><aside class="s-side" aria-label="메뉴">
    <div class="s-who"><span class="s-mark">${icon('pen')}</span><b>Artisan</b></div>
    ${row('흐름', 'flow', `data-do="place" data-shelf=""${now(!stream.shelf && !stream.writing)}`)}
    ${row('찾기', 'search', 'data-do="find"', `<kbd>${KEY.find}</kbd>`)}
    ${row('내 블로그', 'globe', 'data-do="later" data-name="내 블로그"')}
    <h2>카테고리</h2>
    ${each(shelves, (shelf) => row(shelf.name, 'folder', `data-do="place" data-shelf="${shelf.id}"${now(stream.shelf === shelf.id && !stream.writing)}`, state.items.filter((item) => item.shelf === shelf.id).length || ''))}
    <span class="space"></span>
    ${row('설정', 'gear', 'data-do="later" data-name="설정"')}
  </aside>`
}

function streamHome() {
  const tabs = { all: '모두', note: '쪽지', post: '글' }
  return `<main class="s-page">
    ${stream.shelf ? `<h1>${safe(shelfName(stream.shelf))}</h1>` : streamDraft()}
    ${stream.shelf ? '' : `<nav class="tabs" aria-label="보기">${each(Object.entries(tabs), ([only, name]) => `<button type="button" data-do="only" data-only="${only}" aria-pressed="${stream.only === only}">${name}</button>`)}</nav>`}
    <div class="days">${streamDays()}</div>
  </main>`
}

function streamWriting() {
  const item = itemOf(stream.writing)
  const isPost = item.kind === 'post'
  const loose = looseNotes()
  return `<main class="s-page writing">
    <div class="s-bar"><nav class="crumbs" aria-label="위치"><button type="button" class="soft" data-do="back">${icon('left')}흐름</button></nav><span class="space"></span><span class="saving">저장됨</span>${isPost ? publishButton(item) : `<button type="button" class="soft go" data-do="grow" data-id="${item.id}">${icon('grow')}글로 키우기</button>`}</div>
    ${isPost ? `<div class="s-facts">${shelfMenu(item)}<time>${dayName(item.at)}</time></div><textarea class="headline" rows="1" data-edit="title" data-id="${item.id}" placeholder="제목" aria-label="제목">${safe(item.title)}</textarea>` : `<div class="s-facts"><time>${dayName(item.at)} ${clock(item.at)}</time></div>`}
    <textarea class="prose" rows="${isPost ? 6 : 3}" data-edit="text" data-id="${item.id}" placeholder="내용을 적어 보세요" aria-label="내용">${safe(item.text)}</textarea>
    ${isPost ? `<section class="roots">
      ${item.from.length ? `<h2>이 글을 시작한 쪽지</h2><ul>${each(item.from.map(itemOf).filter(Boolean), (note) => `<li><p>${linked(note.text)}</p><time>${dayName(note.at)}</time></li>`)}</ul>` : ''}
      ${loose.length ? `<details><summary class="soft">${icon('plus')}쪽지 더 가져오기</summary><ul>${each(loose.slice(0, 8), (note) => `<li><p>${linked(note.text)}</p><button type="button" class="soft go" data-do="bring" data-id="${note.id}">가져오기</button></li>`)}</ul></details>` : ''}
    </section>` : ''}
  </main>`
}

variants.stream = {
  name: '가 · 흐름',
  begin: () => Object.assign(stream, { only: 'all', shelf: '', writing: '', shown: 30, menu: false }),
  draw() {
    app.innerHTML = `${streamSide()}<div class="s-top"><button type="button" class="round" data-do="side" aria-label="메뉴 열기">${icon('menu')}</button><b>Artisan</b><button type="button" class="round" data-do="find" aria-label="찾기">${icon('search')}</button></div>${stream.writing ? streamWriting() : streamHome()}`
    app.toggleAttribute('data-menu', stream.menu)
    fitAll(app)
  },
  ready: () => matchMedia('(hover: hover)').matches && document.querySelector('[data-draft]')?.focus({ preventScroll: true }),
  open(id) {
    const from = app.querySelector(`[data-item="${id}"]`)
    if (!stream.writing) stream.scroll = scrollY
    if (from) from.style.viewTransitionName = 'growing'
    moving(() => {
      Object.assign(stream, { writing: id, menu: false })
      this.draw()
      app.querySelector('.prose').style.viewTransitionName = 'growing'
      scrollTo(0, 0)
      const item = itemOf(id)
      caretToEnd(app.querySelector(item.kind === 'post' && !item.title ? '.headline' : '.prose'))
    })
  },
  afterUndo: () => itemOf(stream.writing) || (stream.writing = ''),
  noteCame() {
    if (!stream.writing) return this.draw()
    const details = app.querySelector('.roots details')
    if (itemOf(stream.writing).kind === 'post' && !details?.open) this.draw()
  },
  typed(field) {
    if (!field.matches('[data-draft]')) return
    state.draft = field.value
    app.querySelector('[data-do="keep"]').disabled = !field.value.trim()
  },
  keyed(event, command) {
    if (event.target.matches('[data-draft]') && command && event.key === 'Enter') this.acts.keep()
    else if (event.key === 'Escape' && stream.writing) this.acts.back()
  },
  acts: {
    keep() {
      const text = state.draft.trim()
      if (!text) return
      state.draft = ''
      stream.only = stream.only === 'post' ? 'all' : stream.only
      const note = change(() => addItem({ text }))
      variants.stream.draw()
      app.querySelector(`[data-item="${note.id}"]`)?.classList.add('came')
      app.querySelector('[data-draft]').focus({ preventScroll: true })
    },
    'start-post'() {
      const post = change(() => addItem({ kind: 'post', text: state.draft.trim() }))
      state.draft = ''
      variants.stream.open(post.id)
    },
    grow({ id }) {
      const from = app.querySelector(`[data-item="${id}"]`)
      const post = growNotes([id])
      if (from) from.dataset.item = post.id
      variants.stream.open(post.id)
    },
    open: ({ id }) => variants.stream.open(id),
    back() {
      const id = stream.writing
      const item = itemOf(id)
      if (item && !item.text.trim() && !item.title.trim()) removeItem(id)
      moving(() => {
        stream.writing = ''
        variants.stream.draw()
        const to = app.querySelector(`[data-item="${id}"]`)
        if (to) to.style.viewTransitionName = 'growing'
        scrollTo(0, stream.scroll ?? 0)
      })
    },
    remove({ id }) {
      removeItem(id)
      variants.stream.draw()
    },
    bring({ id }) {
      const post = itemOf(stream.writing)
      change(() => bringNote(itemOf(post.id), itemOf(id)), '쪽지를 글 끝에 붙였어요')
      variants.stream.draw()
      app.querySelector('.roots details')?.setAttribute('open', '')
    },
    only({ only }) {
      Object.assign(stream, { only, shown: 30 })
      variants.stream.draw()
    },
    place({ shelf }) {
      Object.assign(stream, { shelf, writing: '', only: 'all', shown: 30, menu: false })
      variants.stream.draw()
      scrollTo(0, 0)
    },
    side() {
      stream.menu = !stream.menu
      app.toggleAttribute('data-menu', stream.menu)
    },
  },
}

addEventListener('scroll', () => {
  const further = state.variant === 'stream' && app.querySelector('[data-further]')
  if (!further || further.getBoundingClientRect().top > innerHeight + 600) return
  stream.shown += 30
  app.querySelector('.days').innerHTML = streamDays()
}, { passive: true })
