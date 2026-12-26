const stage = document.getElementById('studio')
const form = document.getElementById('switch')
const blocks = document.getElementById('blocks')

const BATCH = 40
const NONE = 'none'
const SHORTCUT = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ K' : 'Ctrl K'
const TAIL = ['plain', 'messy', 'long', 'code']
const start = { topic: '', oldest: '', shown: BATCH }
const place = { ...start }
const writing = asked.has('post')
let current
let picked

Object.assign(icons, {
  pen: '<path d="M12 20h8M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  tray: '<path d="M4 13h4.5l1.5 3h4l1.5-3H20M6 5h12l2 8v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5z"/>',
  lock: '<rect x="5.5" y="11" width="13" height="8.5" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.6 2.4 3.6 5 3.6 8s-1 5.6-3.6 8c-2.6-2.4-3.6-5-3.6-8s1-5.6 3.6-8z"/>',
  more: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="2.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  leave: '<path d="M10 4.5H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h4M15 8l4 4-4 4M19 12h-9"/>',
  out: '<path d="M8 16 17 7M9 7h8v8"/>',
  eye: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/>',
  photo: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="m4 16 4.5-4.5 4 4 2.5-2.5 5 5"/><circle cx="15.5" cy="9" r="1.2"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7"/>',
  code: '<path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5"/>',
  quote: '<path d="M5 5v14M10 8h9M10 12h9M10 16h5"/>',
  note: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><path d="M8 10h8M8 14h5"/>',
  table: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M12 5v14"/>',
  line: '<path d="M4 12h16"/>',
  numbers: '<path d="M10 7h10M10 12h10M10 17h10M4.5 5.5 6 5v4M4.5 15h2.2l-2.2 3.5h2.3"/>',
  text: '<path d="M6 6h12M12 6v13"/>',
  close: '<path d="m7 7 10 10M17 7 7 17"/>',
  screen: '<rect x="3.5" y="5" width="17" height="11.5" rx="2"/><path d="M9 20h6"/>',
  phone: '<rect x="7" y="3.5" width="10" height="17" rx="2.5"/><path d="M11 17.5h2"/>',
})

const access = {
  private: { name: '나만 보기', sign: 'lock', publish: '발행' },
  public: { name: '블로그 공개', sign: 'globe', publish: '발행 관리' },
  changed: { name: '고친 내용은 나만 보기', sign: 'pen', publish: '다시 발행' },
}
const savings = { saved: '저장됨', saving: '저장하는 중…', failed: '저장하지 못했어요' }

const carried = () => Object.fromEntries(new FormData(form))
const chosenPlace = () => Object.fromEntries(Object.entries(place).filter(([name, value]) => value !== start[name]))
const address = (more = {}) => `index.html?${new URLSearchParams({ ...carried(), ...frame(), ...more })}`

function conditionOf(at) {
  if (at === 2) return { access: 'private', topic: '' }
  if (at === 4) return { access: 'private', title: '' }
  if (at % 9 === 4) return { access: 'private' }
  return { access: at === 1 || at % 31 === 7 ? 'changed' : 'public' }
}

const myPosts = () => postsOf(form.elements.amount.value, form.elements.lead.value).map((post) => ({ ...post, ...conditionOf(post.place) }))
const inside = (post, topic) => !topic || (topic === NONE ? !post.topic : !!post.topic && within(post, topic))
const nameOf = (topic) => (!topic ? '전체 글' : topic === NONE ? '미분류' : topicOf(topic).name)
const countOf = (posts, topic) => posts.filter((post) => inside(post, topic)).length
const accessOf = (post) => `<span class="access">${icon(access[post.access].sign)}${access[post.access].name}</span>`
const writeButton = () => `<button type="button" class="button primary" data-write>${icon('pen')}글쓰기</button>`

function topicLink(topic, posts, at) {
  const now = topic.id === at.page ? ' aria-current="page"' : topic.id === at.holds ? ' aria-current="true"' : ''
  return `<a class="row" href="${address({ topic: topic.id })}" data-topic="${topic.id}" title="${safe(topic.name)}"${now}><span class="name">${safe(topic.name)}</span><span class="count">${countOf(posts, topic.id)}</span></a><button type="button" class="topic-more" data-later="카테고리 설정" aria-label="${safe(topic.name)} 설정">${icon('more')}</button>`
}

function tree(posts, at) {
  return each(topics, (topic) => {
    const row = topicLink(topic, posts, at)
    if (!topic.children.length) return `<li>${row}</li>`
    const open = unfolded.has(topic.id)
    return `<li>${row}<button type="button" class="fold-topic" data-unfold="${topic.id}" aria-expanded="${open}" aria-label="${safe(topic.name)} 하위 카테고리">${icon('next')}</button>
      <ul${open ? '' : ' hidden'}>${each(topic.children, (child) => `<li>${topicLink(child, posts, at)}</li>`)}</ul></li>`
  })
}

function drawSide(posts, at) {
  const chosen = [at.page, at.holds].find((topic) => topic && topic !== NONE)
  if (chosen && chosen !== marked) unfolded.add(parentOf(chosen).id)
  const moved = chosen !== marked
  marked = chosen
  const scrolled = side.querySelector('.side-scroll')?.scrollTop ?? 0
  const dark = root.dataset.theme === 'dark'
  const shelf = (topic, sign) => `<a class="row" href="${address(topic ? { topic } : {})}" data-topic="${topic}"${at.page === topic ? ' aria-current="page"' : ''}>${icon(sign)}<span class="name">${nameOf(topic)}</span><span class="count">${countOf(posts, topic)}</span></a>`
  side.innerHTML = `<div class="side-head"><a class="who" href="${address()}" data-topic=""><span class="mark" aria-hidden="true">${icon('pen')}</span><b>Artisan</b></a><button type="button" class="round" data-menu aria-label="메뉴 닫기">${icon('panel')}</button></div>
    <div class="side-top">
      <button type="button" class="row" data-write>${icon('pen')}<span class="name">글쓰기</span></button>
      <button type="button" class="row" data-window="search">${icon('search')}<span class="name">내 글 검색</span><kbd>${SHORTCUT}</kbd></button>
    </div>
    <div class="side-scroll">
      ${shelf('', 'posts')}${shelf(NONE, 'tray')}
      <div class="tree-head"><h2 class="side-label" id="topics-title">카테고리</h2><button type="button" class="round" data-later="새 카테고리" aria-label="새 카테고리">${icon('plus')}</button></div>
      <ul class="tree" aria-labelledby="topics-title">${tree(posts, at)}</ul>
    </div>
    <div class="side-foot">
      <div class="pop account" id="account" hidden>
        <button type="button" data-later="블로그 열기">${icon('out')}내 블로그 열기</button>
        <button type="button" data-later="설정">${icon('gear')}설정</button>
        <button type="button" data-flip>${icon(dark ? 'sun' : 'moon')}${dark ? '밝은' : '어두운'} 테마</button>
        <button type="button" data-later="로그아웃">${icon('leave')}로그아웃</button>
      </div>
      <button type="button" class="who" data-pop="account" aria-expanded="false" aria-controls="account"><span class="mark" aria-hidden="true">${safe([...blog.name][0].toUpperCase())}</span><b class="name">${safe(blog.name)}</b>${icon('more')}</button>
    </div>`
  const scroller = side.querySelector('.side-scroll')
  scroller.scrollTop = scrolled
  if (moved) keepInSight(scroller)
}

const menuButton = () => `<button type="button" class="round" data-menu aria-label="메뉴 열기">${icon('menu')}</button>`

function rows(posts, mixed) {
  return `<ul class="rows">${each(posts, (post, index) => {
    const before = index ? posts[index - 1].date : ''
    const [, month, day] = post.date.split('-').map(Number)
    const sameMonth = before.slice(0, 7) === post.date.slice(0, 7)
    const same = (repeated) => (repeated ? ' class="same"' : '')
    return `<li${sameMonth ? '' : ' class="turn"'}><a href="${address({ ...chosenPlace(), post: post.place })}"><time datetime="${post.date}"><span${same(sameMonth)}>${month}월</span> <span${same(before === post.date)}>${day}일</span></time><span class="what"><b>${titleOf(post)}</b>${post.access === 'public' ? '' : accessOf(post)}<span class="excerpt">${safe(post.text)}</span></span>${mixed ? `<span class="where">${safe(nameOf(post.topic || NONE))}</span>` : ''}</a></li>`
  })}</ul>`
}

function cards(posts, mixed) {
  return `<ul class="cards">${each(posts, (post) => {
    const [, month, day] = post.date.split('-').map(Number)
    const front = post.cover ? `<img src="${coverOf(post.cover)}" alt="" loading="lazy">` : post.text ? `<span class="glimpse">${safe(post.text)}</span>` : icon('posts')
    return `<li><a href="${address({ ...chosenPlace(), post: post.place })}"><span class="front">${front}</span><b>${titleOf(post)}</b><span class="about">${mixed ? `<span class="name">${safe(nameOf(post.topic || NONE))}</span>` : ''}<time datetime="${post.date}">${month}월 ${day}일</time></span>${post.access === 'public' ? '' : accessOf(post)}</a></li>`
  })}</ul>`
}

function list(everyPost) {
  const posts = everyPost.filter((post) => inside(post, place.topic))
  const ordered = place.oldest ? posts.toReversed() : posts
  const left = ordered.length - place.shown
  const parent = place.topic && place.topic !== NONE ? parentOf(place.topic) : null
  const above = parent && parent.id !== place.topic ? parent.id : ''
  const mixed = !place.topic || (parent?.id === place.topic && parent.children.length > 0)
  const order = place.oldest ? '오래된순' : '최신순'
  const draw = root.dataset.layout === 'cards' ? cards : rows
  const layout = (value, name, sign) => `<button type="button" data-show="${value}" aria-label="${name}로 보기" aria-pressed="${root.dataset.layout === value}">${icon(sign)}</button>`
  return `<div class="page"><main>
    ${above ? `<p class="path"><a class="name" href="${address({ topic: above })}" data-topic="${above}">${safe(nameOf(above))}</a></p>` : ''}
    <div class="past-head"><h1><span class="name">${safe(nameOf(place.topic))}</span><span class="count">${posts.length}</span></h1>
      ${posts.length ? `<div class="tools"><button type="button" class="sort" data-sort aria-label="정렬: ${order}">${icon('sort')}<span>${order}</span></button><div class="layouts" role="group" aria-label="보기 방식">${layout('list', '리스트', 'list')}${layout('cards', '카드', 'grid')}</div></div>${writeButton()}` : ''}
    </div>
    ${posts.length ? each([...Map.groupBy(ordered.slice(0, place.shown), yearOf)], ([year, those]) => `<section class="year"><h3>${year}<span class="unit">년</span></h3>${draw(those, mixed)}</section>`) : `<div class="nothing"><p>아직 이곳에 쓴 글이 없어요.</p>${writeButton()}</div>`}
    ${left > 0 ? `<button type="button" class="next" data-next>${Math.min(left, BATCH)}편 더 보기<span class="count">${left}편 남음</span></button>` : ''}
  </main></div>`
}

const styles = [
  ['bold', '굵게', '<b>B</b>'],
  ['italic', '기울임', '<i>I</i>'],
  ['underline', '밑줄', '<u>U</u>'],
  ['strikeThrough', '취소선', '<s>S</s>'],
]
const kinds = [
  ['p', '문단', 'text'],
  ['h2', '제목 1', '1'],
  ['h3', '제목 2', '2'],
  ['h4', '제목 3', '3'],
  ['insertUnorderedList', '글머리 목록', 'list'],
  ['insertOrderedList', '번호 목록', 'numbers'],
  ['blockquote', '인용', 'quote'],
  ['', '콜아웃', 'note'],
  ['', '코드', 'code'],
  ['', '표', 'table'],
  ['', '그림', 'photo'],
  ['insertHorizontalRule', '구분선', 'line'],
]

const kindSign = (sign) => (icons[sign] ? icon(sign) : `<span class="letter">H${sign}</span>`)

function toolbar() {
  const heading = (tag, name, level) => `<button type="button" data-kind="${tag}" aria-label="${name}" title="${name}">H${level}</button>`
  return `<div class="tooling" role="toolbar" aria-label="글자 서식">
    <button type="button" class="insert" data-blocks aria-expanded="false" aria-controls="blocks">${icon('plus')}블록</button><span class="gap"></span>
    ${each(kinds.slice(1, 4), ([tag, name, level]) => heading(tag, name, level))}<span class="gap"></span>
    ${each(styles, ([style, name, sign]) => `<button type="button" data-style="${style}" aria-label="${name}" title="${name}">${sign}</button>`)}
    <button type="button" data-later="인라인 코드" aria-label="인라인 코드" title="인라인 코드">${icon('code')}</button><button type="button" data-later="링크 넣기" aria-label="링크" title="링크">${icon('link')}</button>
  </div>`
}

function sheetHead(post) {
  const path = pathName(post.topic)
  return `<div class="sheet-head">
      <p class="meta"><span class="topic-pick" title="${safe(path)}"><span class="name">${safe(path)}</span>${icon('down')}<select data-topic-pick aria-label="카테고리">${topicOptions(post.topic)}</select></span>${dateOf(post)}${accessOf(post)}</p>
      ${post.cover ? '' : `<button type="button" class="quiet" data-later="표지 고르기">${icon('photo')}표지 추가</button>`}
    </div>`
}

function pickTopic(topic) {
  picked = topic
  if (current.access === 'public') form.elements.access.value = 'changed'
  show()
}

function sheet(post) {
  const body = form.elements.body.value
  const { html } = render(bodies[body === 'auto' ? TAIL[post.place % TAIL.length] : body])
  return `${toolbar()}<div class="page sheet"><main>
    <h1 class="unseen">글쓰기</h1>
    ${sheetHead(post)}
    <textarea class="title${isLong(post) ? ' long' : ''}" rows="1" aria-label="제목" placeholder="제목">${safe(post.title)}</textarea>
    ${post.cover ? `<button type="button" class="cover" data-later="표지 바꾸기" aria-label="표지 바꾸기"><img src="${coverOf(post.cover)}" alt=""><span>표지 바꾸기</span></button>` : ''}
    <div class="post-body" contenteditable="true" role="textbox" aria-multiline="true" aria-label="본문" data-hint="여기에 글을 씁니다. /를 치면 블록을 고를 수 있습니다.">${html}</div>
  </main></div>`
}

function drawWriteBar(post) {
  const save = form.elements.save.value
  const published = post.access !== 'private'
  bar.innerHTML = `${menuButton()}<a class="back" href="${address(chosenPlace())}" aria-label="글 목록으로">${icon('back')}<span>${safe(nameOf(place.topic))}</span></a>
    <span class="saving ${save}" role="status">${savings[save]}</span>
    <button type="button" class="button" data-window="preview" aria-label="미리보기">${icon('eye')}<span>미리보기</span></button>
    <button type="button" class="button${post.access === 'public' ? '' : ' primary'}" data-window="publish">${access[post.access].publish}</button>
    <div class="holder"><button type="button" class="round" data-pop="extra" aria-expanded="false" aria-controls="extra" aria-label="더 보기">${icon('more')}</button>
      <div class="pop extra" id="extra" hidden>
        ${published ? `<button type="button" data-later="블로그에서 보기">${icon('out')}블로그에서 보기</button><button type="button" data-later="링크 복사">${icon('link')}링크 복사</button>` : ''}
        <button type="button" data-later="표지 고르기">${icon('photo')}${post.cover ? '표지 바꾸기' : '표지 추가'}</button>
        <button type="button" class="danger" data-later="글 지우기">${icon('trash')}지우기</button>
      </div></div>`
}

const grow = (title) => {
  title.style.height = 'auto'
  title.style.height = `${title.scrollHeight}px`
}

function show() {
  closePops()
  const posts = myPosts()
  root.dataset.view = writing ? 'write' : 'list'
  if (writing) {
    const at = Math.min(Math.max(Number(asked.get('post')) || 0, 0), Math.max(posts.length - 1, 0))
    const found = posts[at] ?? { title: '', topic: '', text: '', date: '2026-12-26', access: 'private', place: 0, cover: '' }
    const wanted = form.elements.access.value
    const { title = found.title } = leads[form.elements.lead.value]
    const post = { ...found, title, topic: picked ?? found.topic, access: wanted === 'auto' ? found.access : wanted }
    document.title = `${post.title.trim() || '제목 없음'} · Artisan`
    current = post
    drawSide(posts, { holds: post.topic || NONE })
    drawWriteBar(post)
    history.replaceState(null, '', address({ ...chosenPlace(), post: at }))
    const { amount, body, lead } = carried()
    const drawn = JSON.stringify([amount, body, lead])
    if (stage.dataset.drawn === drawn) {
      stage.querySelector('.sheet-head').outerHTML = sheetHead(post)
      return
    }
    stage.dataset.drawn = drawn
    stage.innerHTML = sheet(post)
    for (const extra of stage.querySelectorAll('[data-copy-code], [data-anchor]')) extra.remove()
    for (const numbered of stage.querySelectorAll('.post-body ol')) numbered.style.setProperty('--digits', String(numbered.start + numbered.children.length - 1).length)
    grow(stage.querySelector('.title'))
    return
  }
  document.title = `${nameOf(place.topic)} · Artisan`
  drawSide(posts, { page: place.topic })
  bar.innerHTML = `${menuButton()}<a class="name" href="${address()}" data-topic="">Artisan</a><button type="button" class="round" data-window="search" aria-label="내 글 검색">${icon('search')}</button>`
  stage.innerHTML = list(posts)
  history.replaceState(null, '', address(chosenPlace()))
}

function closePops() {
  for (const pop of document.querySelectorAll('.pop')) pop.hidden = true
  for (const opener of document.querySelectorAll('[data-pop], [data-blocks]')) opener.setAttribute('aria-expanded', 'false')
}

let caret
function openBlocks({ left, bottom, top }) {
  blocks.innerHTML = each(kinds, ([kind, name, sign]) => `<button type="button" data-kind="${kind}">${kindSign(sign)}${name}</button>`)
  blocks.hidden = false
  const under = innerHeight - bottom > blocks.offsetHeight + 12
  blocks.style.left = `${Math.max(8, Math.min(left, root.clientWidth - blocks.offsetWidth - 8))}px`
  blocks.style.top = `${under ? bottom + 6 : Math.max(8, top - blocks.offsetHeight - 6)}px`
  blocks.firstElementChild.focus()
}

function keepCaret() {
  const selected = getSelection()
  const body = stage.querySelector('.post-body')
  if (selected.rangeCount && body?.contains(selected.anchorNode)) caret = selected.getRangeAt(0).cloneRange()
}

function backToCaret() {
  const body = stage.querySelector('.post-body')
  if (document.activeElement === body) return
  body.focus({ preventScroll: true })
  if (!caret || !body.contains(caret.startContainer)) return
  getSelection().removeAllRanges()
  getSelection().addRange(caret)
}

const actions = {
  topic: (topic) => Object.assign(place, start, { topic, oldest: place.oldest }),
  sort: () => Object.assign(place, { oldest: place.oldest ? '' : '1', shown: BATCH }),
  show: (layout) => (root.dataset.layout = layout),
  next: () => Object.assign(place, { shown: place.shown + BATCH }),
}

function act(target) {
  const { later, pop, kind, style, window: pane } = target.dataset
  if (pane) return openWindow(pane)
  if (later) {
    closePops()
    return say(`${later}: 이번 시안에는 없습니다.`)
  }
  if ('write' in target.dataset) return location.assign(address({ ...chosenPlace(), lead: 'blank', body: 'empty', access: 'private', post: 0 }))
  if (pop) {
    const menu = document.getElementById(pop)
    const opening = menu.hidden
    closePops()
    menu.hidden = !opening
    target.setAttribute('aria-expanded', String(opening))
    if (opening) menu.querySelector('button').focus()
    return
  }
  if ('blocks' in target.dataset) {
    const opening = blocks.hidden
    closePops()
    if (!opening) return
    target.setAttribute('aria-expanded', 'true')
    return openBlocks(target.getBoundingClientRect())
  }
  if (kind === undefined && !style) return
  closePops()
  if (kind === '') return say('이 블록은 시안에서 넣지 않습니다.')
  backToCaret()
  if (style) return document.execCommand(style)
  if (/^(p|h\d|blockquote)$/.test(kind)) return document.execCommand('formatBlock', false, kind)
  document.execCommand(kind)
}

document.addEventListener('mousedown', (event) => {
  if (event.target.closest('.tooling button')) event.preventDefault()
})
document.addEventListener('selectionchange', keepCaret)
document.addEventListener('click', (event) => {
  const target = event.target.closest('a, button')
  if (!target) return closePops()
  if ('flip' in target.dataset) return side.querySelector('[data-pop]').focus({ preventScroll: true })
  const [action, value] = Object.entries(target.dataset).find(([name]) => actions[name]) ?? []
  if (!action) return target.matches('button') ? act(target) : undefined
  if (writing) return
  event.preventDefault()
  const before = place.shown
  const area = stage.contains(target) ? stage : side.contains(target) ? side : bar
  actions[action](value)
  show()
  const again = action === 'next' ? stage.querySelectorAll('.year a')[before] : area.querySelector(`[data-${action}${value ? `="${value}"` : ''}]`)
  again?.focus({ preventScroll: true })
  if (action !== 'topic') return
  if (root.hasAttribute('data-drawer')) toggleMenu()
  scrollTo(0, 0)
})

addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.querySelector('.pop:not([hidden])')) {
    const opener = document.querySelector('[data-pop][aria-expanded="true"]')
    const fromBlocks = !blocks.hidden
    closePops()
    if (fromBlocks) backToCaret()
    else opener?.focus({ preventScroll: true })
    return
  }
  const menu = event.target.closest?.('.pop')
  if (menu && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault()
    const choices = [...menu.querySelectorAll('button')]
    const step = event.key === 'ArrowDown' ? 1 : -1
    choices.at((choices.indexOf(event.target) + step) % choices.length).focus()
  }
  if (event.key === '/' && !event.isComposing && event.target.matches?.('.post-body')) {
    const selected = getSelection()
    const range = selected.getRangeAt(0)
    const block = range.startContainer.nodeType === Node.TEXT_NODE ? range.startContainer.parentElement : range.startContainer
    if (block.textContent.trim()) return
    event.preventDefault()
    keepCaret()
    closePops()
    openBlocks(block.children[range.startOffset]?.getBoundingClientRect() ?? block.getBoundingClientRect())
  }
}, true)
stage.addEventListener('input', (event) => {
  if (event.target.matches('.title')) grow(event.target)
})
stage.addEventListener('keydown', (event) => {
  if (!event.target.matches('.title') || event.key !== 'Enter' || event.isComposing) return
  event.preventDefault()
  stage.querySelector('.post-body').focus()
})
addEventListener('resize', () => writing && grow(stage.querySelector('.title')))
stage.addEventListener('change', (event) => {
  if (!event.target.matches('[data-topic-pick]')) return
  pickTopic(event.target.value)
  stage.querySelector('[data-topic-pick]').focus({ preventScroll: true })
})
form.addEventListener('change', () => {
  if (!writing) Object.assign(place, start)
  show()
})

restore(form)
Object.assign(place, { topic: asked.get('topic') ?? '', oldest: asked.get('oldest') ?? '', shown: Number(asked.get('shown')) || BATCH })
show()
if (windows[asked.get('window')]) openWindow(asked.get('window'))
