const desk = { tab: 'note', open: '', picked: [], shelf: '', words: '', shown: 40, narrow: 'list' }

function deskRows() {
  const words = desk.words.trim().toLowerCase()
  const isNotes = desk.tab === 'note'
  const items = (isNotes ? looseNotes() : posts().filter((post) => !desk.shelf || post.shelf === desk.shelf)).filter((item) => `${item.title} ${item.text}`.toLowerCase().includes(words))
  if (!items.length) return `<p class="nothing">${words ? '맞는 것이 없어요' : isNotes ? '떠오른 것을 위에 적어 보세요' : '아직 글이 없어요'}</p>`
  const writing = itemOf(desk.open)?.kind === 'post'
  const noteRow = (note) => {
    const at = desk.picked.indexOf(note.id)
    return `<li class="d-row"${note.id === desk.open ? ' data-open' : ''}${at >= 0 ? ' data-picked' : ''} draggable="true" data-note="${note.id}">
      <button type="button" class="pick" data-do="pick" data-id="${note.id}" aria-pressed="${at >= 0}" aria-label="쪽지 고르기">${at >= 0 ? at + 1 : ''}</button>
      <button type="button" class="about" data-do="open" data-id="${note.id}"><span>${linked(note.text)}</span><time>${shortTime(note.at)}</time></button>
      ${writing ? `<button type="button" class="put soft go" data-do="put" data-id="${note.id}">${icon('plus')}넣기</button>` : ''}</li>`
  }
  const postRow = (post) => `<li class="d-row"${post.id === desk.open ? ' data-open' : ''}><button type="button" class="about" data-do="open" data-id="${post.id}"><b>${titleOf(post)}</b><span>${safe(post.text)}</span><time>${shortTime(post.at)}${post.open ? ' · 블로그 공개' : ''}</time></button></li>`
  return `<ul>${each(items.slice(0, desk.shown), isNotes ? noteRow : postRow)}</ul>${items.length > desk.shown ? '<div data-further></div>' : ''}`
}

function deskList() {
  const tab = (kind, name, count) => `<button type="button" data-do="tab" data-tab="${kind}" aria-pressed="${desk.tab === kind}">${name}<small>${count}</small></button>`
  return `<section class="d-list" aria-label="목록">
    <header><nav class="d-tabs">${tab('note', '쪽지', looseNotes().length)}${tab('post', '글', posts().length)}</nav><button type="button" class="round" data-do="start-post" aria-label="새 글 쓰기">${icon('pen')}</button></header>
    ${desk.tab === 'note' ? `<label class="d-new">${icon('plus')}<textarea rows="1" data-draft placeholder="쪽지 적고 Enter" aria-label="새 쪽지">${safe(state.draft)}</textarea><button type="button" class="soft go" data-do="keep"${state.draft.trim() ? '' : ' hidden'}>적기</button></label>` : `<div class="d-shelf holder"><button type="button" class="soft" data-do="menu" aria-expanded="false">${icon('folder')}${desk.shelf ? safe(shelfName(desk.shelf)) : '모든 카테고리'}${icon('down')}</button><div class="pop" hidden>${each([{ id: '', name: '모든 카테고리' }, ...shelves], (shelf) => `<button type="button" data-do="shelf" data-shelf="${shelf.id}"><span>${safe(shelf.name)}</span>${shelf.id === desk.shelf ? icon('check') : ''}</button>`)}</div></div>`}
    <label class="d-find">${icon('search')}<input data-filter value="${safe(desk.words)}" placeholder="목록에서 찾기" aria-label="목록에서 찾기"></label>
    <div class="d-rows">${deskRows()}</div>
  </section>`
}

const deskBar = (more) => `<div class="d-bar"><button type="button" class="round d-back" data-do="list" aria-label="목록으로">${icon('left')}</button><span class="space"></span>${more}</div>`

function deskGather() {
  const notes = desk.picked.map(itemOf)
  return `${deskBar(`<button type="button" class="button" data-do="unpick">고르기 취소</button><button type="button" class="button strong" data-do="tie">글 한 편으로 묶기</button>`)}
    <div class="d-paper gather"><h1>쪽지 ${notes.length}개</h1><ol>${each(notes, (note, at) => `<li draggable="true" data-piece="${note.id}"><p>${linked(note.text)}</p><span class="order"><button type="button" class="round" data-do="move" data-id="${note.id}" data-step="-1" aria-label="위로"${at ? '' : ' disabled'}>${icon('up')}</button><button type="button" class="round" data-do="move" data-id="${note.id}" data-step="1" aria-label="아래로"${at < notes.length - 1 ? '' : ' disabled'}>${icon('down')}</button><button type="button" class="round" data-do="pick" data-id="${note.id}" aria-label="빼기">${icon('close')}</button></span></li>`)}</ol></div>`
}

function deskWork() {
  if (desk.picked.length) return deskGather()
  const item = itemOf(desk.open)
  if (!item) return `<div class="d-empty"><p>쪽지를 고르면 여기에서 펼쳐집니다.<br>여러 개를 골라 글 한 편으로 묶을 수도 있어요.</p></div>`
  const remove = `<button type="button" class="round" data-do="remove" data-id="${item.id}" aria-label="지우기">${icon('trash')}</button>`
  if (item.kind === 'note') {
    return `${deskBar(`<span class="saving">저장됨</span>${remove}<button type="button" class="button strong" data-do="grow" data-id="${item.id}">글로 키우기</button>`)}
      <div class="d-paper"><time>${dayName(item.at)} ${clock(item.at)}</time><textarea class="d-text note" rows="4" data-edit="text" data-id="${item.id}" aria-label="쪽지">${safe(item.text)}</textarea></div>`
  }
  return `${deskBar(`<span class="saving">저장됨</span>${remove}${publishButton(item)}`)}
    <div class="d-paper">${shelfMenu(item)}<textarea class="headline" rows="1" data-edit="title" data-id="${item.id}" placeholder="제목" aria-label="제목">${safe(item.title)}</textarea>
      <textarea class="d-text prose" rows="10" data-edit="text" data-id="${item.id}" placeholder="왼쪽 쪽지를 끌어다 놓거나 바로 적어 보세요" aria-label="내용">${safe(item.text)}</textarea>
      ${item.from.length ? `<p class="d-from">${icon('note')}쪽지 ${item.from.length}개로 쓰는 글</p>` : ''}</div>`
}

function drawDeskList() {
  const old = app.querySelector('.d-list')
  const scrolled = old.scrollTop
  old.outerHTML = deskList()
  const list = app.querySelector('.d-list')
  fitAll(list)
  list.scrollTop = scrolled
  watchDesk(list)
}
function drawDeskWork() {
  const work = app.querySelector('.d-work')
  work.innerHTML = deskWork()
  fitAll(work)
  work.scrollTop = 0
}
function watchDesk(list) {
  list.addEventListener('scroll', () => {
    if (!list.querySelector('[data-further]') || list.scrollTop + list.clientHeight < list.scrollHeight - 500) return
    desk.shown += 40
    list.querySelector('.d-rows').innerHTML = deskRows()
  }, { passive: true })
}

function openOnDesk(id) {
  const item = itemOf(id)
  Object.assign(desk, { open: id, picked: [], narrow: 'work' })
  app.dataset.narrow = 'work'
  drawDeskList()
  drawDeskWork()
  caretToEnd(app.querySelector(item.kind === 'post' && !item.title ? '.headline' : '.d-text'))
}

function putNote(id, at) {
  const field = app.querySelector('.d-text.prose')
  const spot = at ?? field.selectionStart
  const before = field.value.slice(0, spot).trimEnd()
  const after = field.value.slice(spot).trimStart()
  const text = [before, itemOf(id).text, after].filter(Boolean).join('\n\n')
  const end = (before ? before.length + 2 : 0) + itemOf(id).text.length
  change(() => bringNote(itemOf(desk.open), itemOf(id), text), '쪽지를 글에 넣었어요')
  drawDeskList()
  drawDeskWork()
  const next = app.querySelector('.d-text.prose')
  next.focus({ preventScroll: true })
  next.setSelectionRange(end, end)
}

variants.desk = {
  name: '나 · 책상',
  begin() {
    Object.assign(desk, { tab: 'note', open: '', picked: [], shelf: '', words: '', shown: 40, narrow: 'list' })
    desk.open = innerWidth > 960 ? (looseNotes()[0]?.id ?? '') : ''
  },
  draw() {
    const place = (sign, name, more) => `<button type="button" class="round" aria-label="${name}" title="${name}" ${more}>${icon(sign)}</button>`
    app.innerHTML = `<nav class="d-rail" aria-label="메뉴"><span class="s-mark">${icon('pen')}</span>${place('search', '찾기', 'data-do="find"')}${place('globe', '내 블로그', 'data-do="later" data-name="내 블로그"')}${place('folder', '카테고리 편집', 'data-do="later" data-name="카테고리 편집"')}<span class="space"></span>${place('gear', '설정', 'data-do="later" data-name="설정"')}</nav>${deskList()}<main class="d-work">${deskWork()}</main>`
    app.dataset.narrow = desk.narrow
    fitAll(app)
    watchDesk(app.querySelector('.d-list'))
  },
  open(id) {
    desk.tab = itemOf(id).kind
    openOnDesk(id)
  },
  afterUndo() {
    desk.picked = desk.picked.filter((id) => itemOf(id) && !itemOf(id).into)
    if (!itemOf(desk.open)) desk.open = ''
  },
  noteCame: drawDeskList,
  edited: (item) => {
    const line = app.querySelector('.d-row[data-open] .about')
    if (!line) return
    line.querySelector('span:not(.untitled)').innerHTML = linked(item.text)
    if (item.kind === 'post') line.querySelector('b').innerHTML = titleOf(item)
  },
  typed(field) {
    if (field.matches('[data-draft]')) {
      state.draft = field.value
      app.querySelector('[data-do="keep"]').hidden = !field.value.trim()
    }
    if (!field.matches('[data-filter]')) return
    Object.assign(desk, { words: field.value, shown: 40 })
    app.querySelector('.d-rows').innerHTML = deskRows()
  },
  keyed(event) {
    if (event.target.matches('[data-draft]') && event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      this.acts.keep()
    }
    if (event.key === 'Escape' && desk.picked.length) this.acts.unpick()
  },
  acts: {
    keep() {
      const text = state.draft.trim()
      if (!text) return
      state.draft = ''
      const note = change(() => addItem({ text }))
      drawDeskList()
      app.querySelector(`[data-note="${note.id}"]`)?.classList.add('came')
      app.querySelector('[data-draft]').focus()
    },
    tab({ tab }) {
      Object.assign(desk, { tab, words: '', shown: 40 })
      drawDeskList()
    },
    shelf({ shelf }) {
      desk.shelf = shelf
      drawDeskList()
    },
    open: ({ id }) => openOnDesk(id),
    pick({ id }) {
      desk.picked = desk.picked.includes(id) ? desk.picked.filter((other) => other !== id) : [...desk.picked, id]
      drawDeskList()
      drawDeskWork()
    },
    unpick() {
      desk.picked = []
      drawDeskList()
      drawDeskWork()
    },
    move({ id, step }) {
      const at = desk.picked.indexOf(id)
      desk.picked.splice(at, 1)
      desk.picked.splice(at + Number(step), 0, id)
      drawDeskList()
      drawDeskWork()
    },
    tie: () => openOnDesk(growNotes(desk.picked).id),
    grow: ({ id }) => openOnDesk(growNotes([id]).id),
    'start-post'() {
      openOnDesk(change(() => addItem({ kind: 'post' })).id)
    },
    put: ({ id }) => putNote(id),
    remove({ id }) {
      removeItem(id)
      desk.open = ''
      desk.narrow = 'list'
      variants.desk.draw()
    },
    list() {
      desk.narrow = 'list'
      app.dataset.narrow = 'list'
    },
  },
}

let carrying = ''
document.addEventListener('dragstart', (event) => {
  const from = event.target.closest?.('[data-note], [data-piece]')
  if (!from) return
  carrying = from.dataset.note ?? from.dataset.piece
  event.dataTransfer.effectAllowed = 'copyMove'
  event.dataTransfer.setData('text/plain', itemOf(carrying).text)
  from.classList.add('carried')
})
document.addEventListener('dragover', (event) => {
  if (!carrying || !event.target.closest?.('.d-paper')) return
  event.preventDefault()
  app.querySelector('.d-work').dataset.over = ''
})
document.addEventListener('dragend', () => {
  carrying = ''
  document.querySelector('.carried')?.classList.remove('carried')
  delete app.querySelector('.d-work')?.dataset.over
})
document.addEventListener('drop', (event) => {
  if (!carrying) return
  const id = carrying
  event.preventDefault()
  delete app.querySelector('.d-work')?.dataset.over
  const piece = event.target.closest('[data-piece]')
  if (piece && desk.picked.includes(id)) {
    const to = desk.picked.indexOf(piece.dataset.piece)
    desk.picked = desk.picked.filter((other) => other !== id)
    desk.picked.splice(to, 0, id)
    drawDeskList()
    return drawDeskWork()
  }
  if (event.target.closest('.gather') && !desk.picked.includes(id)) return variants.desk.acts.pick({ id })
  if (!event.target.closest('.d-paper') || itemOf(desk.open)?.kind !== 'post') return
  const field = app.querySelector('.d-text.prose')
  const spot = document.caretPositionFromPoint?.(event.clientX, event.clientY)
  putNote(id, spot?.offsetNode === field ? spot.offset : field.value.length)
})
