const paper = { shown: 12, blank: '' }

const paperTools = (item, last) => `<span class="p-tools">${last ? '' : `<button type="button" class="round" data-do="join" data-id="${item.id}" aria-label="아래 종이와 붙이기" title="아래 종이와 붙이기">${icon('join')}</button>`}<button type="button" class="round" data-do="remove" data-id="${item.id}" aria-label="지우기" title="지우기">${icon('trash')}</button></span>`

const paperFacts = (item) => (item.kind === 'post' ? `${shelfMenu(item)}${publishButton(item)}` : `<time>${clock(item.at)}</time>`)

function onePaper(item, at, list) {
  const isBlank = item.id === paper.blank
  const lead = !isBlank && startOf(item.at) !== startOf(list[at - 1]?.id === paper.blank ? 0 : (list[at - 1]?.at ?? 0)) ? `<h2 class="p-day" id="day-${startOf(item.at)}">${dayName(item.at)}</h2>` : ''
  return `${lead}<article class="sheet" data-item="${item.id}" data-kind="${item.kind}"${isBlank ? ' data-blank' : ''}>
    <header><textarea class="p-title" rows="1" data-edit="title" data-id="${item.id}" placeholder="제목을 붙이면 글이 됩니다" aria-label="제목">${safe(item.title)}</textarea><div class="p-facts">${isBlank ? '' : paperFacts(item)}</div></header>
    <textarea class="p-text" rows="1" data-edit="text" data-id="${item.id}" placeholder="${isBlank ? '여기에 바로 적으세요' : ''}" aria-label="내용">${safe(item.text)}</textarea>
    ${isBlank ? '' : paperTools(item, at === list.length - 1)}
  </article>`
}

const allPapers = () => [itemOf(paper.blank), ...newestFirst(state.items.filter((item) => !item.into && item.id !== paper.blank))].filter(Boolean)

function dropBlank() {
  const blank = itemOf(paper.blank)
  if (blank && !blank.text.trim() && !blank.title.trim()) state.items = state.items.filter((item) => item !== blank)
  paper.blank = ''
}
function freshPaper() {
  dropBlank()
  paper.blank = addItem({}).id
}

variants.paper = {
  name: '다 · 빈 종이',
  begin() {
    paper.shown = 12
    freshPaper()
  },
  places: () => [
    { name: '내 블로그', icon: 'globe' },
    ...shelves.map((shelf) => ({ name: shelf.name, icon: 'folder' })),
    { name: '설정', icon: 'gear' },
  ],
  draw() {
    if (!itemOf(paper.blank)) freshPaper()
    const list = allPapers()
    const some = list.slice(0, paper.shown)
    const days = [...new Set(list.slice(1).map((item) => startOf(item.at)))].slice(0, 12)
    app.innerHTML = `<div class="p-top"><button type="button" class="p-who" data-do="find" aria-label="찾기와 이동"><span class="s-mark">${icon('pen')}</span><kbd>${KEY.find}</kbd></button><span class="space"></span><span class="saving"></span><button type="button" class="button" data-do="new-paper">새 종이</button></div>
      <main class="p-roll">${some.map(onePaper).join('')}${list.length > paper.shown ? '<div class="further" data-further></div>' : ''}</main>
      <nav class="p-days" aria-label="날짜로 가기">${each(days, (day) => `<button type="button" data-do="day" data-day="${day}">${dayName(day)}</button>`)}</nav>`
    fitAll(app)
    this.typed()
  },
  typed() {
    const blank = itemOf(paper.blank)
    app.querySelector('[data-do="new-paper"]').classList.toggle('strong', !!(blank?.text.trim() || blank?.title.trim()))
  },
  ready: () => app.querySelector('[data-blank] .p-text').focus({ preventScroll: true }),
  open(id) {
    paper.shown = Math.max(paper.shown, allPapers().findIndex((item) => item.id === id) + 4)
    this.draw()
    const sheet = app.querySelector(`[data-item="${id}"]`)
    sheet.scrollIntoView({ block: 'center' })
    caretToEnd(sheet.querySelector('.p-text'))
  },
  edited(item, field) {
    const kind = item.title.trim() ? 'post' : 'note'
    if (kind === item.kind) return
    item.kind = kind
    if (kind === 'note') item.open = false
    const sheet = field.closest('.sheet')
    sheet.dataset.kind = kind
    if (!sheet.hasAttribute('data-blank') || kind === 'post') sheet.querySelector('.p-facts').innerHTML = paperFacts(item)
    fit(sheet.querySelector('.p-title'))
  },
  keyed(event, command) {
    if (command && event.key === 'Enter') this.acts['new-paper']()
  },
  acts: {
    'new-paper'() {
      const blank = itemOf(paper.blank)
      const used = blank?.text.trim() || blank?.title.trim()
      if (used) blank.at = Date.now()
      freshPaper()
      variants.paper.draw()
      scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' })
      if (used) app.querySelector('.p-roll').classList.add('pushed')
      variants.paper.ready()
    },
    remove({ id }) {
      removeItem(id)
      variants.paper.draw()
    },
    join({ id }) {
      const list = allPapers()
      const upper = itemOf(id)
      const lower = list[list.indexOf(upper) + 1]
      const top = scrollY
      change(() => {
        const into = itemOf(upper.id)
        const gone = itemOf(lower.id)
        into.text = [into.text.trimEnd(), gone.title, gone.text].filter(Boolean).join('\n\n')
        state.items = state.items.filter((item) => item !== gone)
      }, '두 종이를 하나로 붙였어요')
      variants.paper.draw()
      scrollTo(0, top)
    },
    day({ day }) {
      const at = allPapers().findIndex((item) => item.id !== paper.blank && startOf(item.at) === Number(day))
      if (at + 6 > paper.shown) {
        paper.shown = at + 12
        variants.paper.draw()
      }
      document.getElementById(`day-${day}`)?.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' })
    },
  },
}

addEventListener('scroll', () => {
  const further = state.variant === 'paper' && app.querySelector('[data-further]')
  if (!further || further.getBoundingClientRect().top > innerHeight + 800) return
  const from = paper.shown
  paper.shown += 12
  const list = allPapers()
  const more = document.createElement('div')
  more.className = 'more'
  more.innerHTML = list.slice(0, paper.shown).map((item, at, some) => (at < from ? '' : onePaper(item, at, some))).join('')
  further.before(more)
  fitAll(more)
  if (list.length <= paper.shown) further.remove()
}, { passive: true })
