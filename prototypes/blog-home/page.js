const stage = document.getElementById('blog')
const form = document.getElementById('switch')

const BATCH = 40
const RECENT_POSTS = 5

const carried = () => ({ amount: form.elements.amount.value })
const start = { all: '', topic: '', oldest: false, shown: BATCH }
const place = { ...start }

function addressOf(post) {
  const state = new URLSearchParams({ ...Object.fromEntries(new FormData(form)), ...frame(), post: post.place })
  return `../blog-post/index.html?${state}`
}

function recent(posts) {
  const latest = posts.slice(0, RECENT_POSTS)
  return `<section class="block" aria-labelledby="recent-title">
    <div class="block-head"><h2 id="recent-title">최근 글</h2>${posts.length > RECENT_POSTS ? `<a class="quiet" href="${homeAddress({ all: true })}" data-all>전체 글 ${posts.length}편 보기</a>` : ''}</div>
    <ul class="lines">${each(latest, (post) => `<li><a href="${addressOf(post)}"><b>${titleOf(post)}</b><span class="name">${safe(topicOf(post.topic).name)}</span>${dateOf(post)}</a></li>`)}</ul>
  </section>`
}

function profile() {
  return `<header class="profile">${mark()}<h1>${safe(blog.name)}</h1>${blog.tagline ? `<p class="tagline">${safe(blog.tagline)}</p>` : ''}${blog.intro ? `<p class="intro">${safe(blog.intro)}</p>` : ''}${blog.links?.length ? `<p class="links">${each(blog.links, outsideLink)}</p>` : ''}</header>`
}

function dashboard(posts) {
  if (!posts.length) return `${profile()}<p class="empty">아직 공개한 글이 없어요.</p>`
  const days = writingDays(posts)
  return `${profile()}${facts(posts, days)}${record(posts, days)}${recent(posts)}`
}

function rows(inside, mixed) {
  return `<ul class="rows">${each(inside, (post, index) => {
    const before = index ? inside[index - 1].date : ''
    const [, month, day] = post.date.split('-').map(Number)
    const sameMonth = before.slice(0, 7) === post.date.slice(0, 7)
    const sameDay = before === post.date
    return `<li${sameMonth ? '' : ' class="turn"'}><a href="${addressOf(post)}"><time datetime="${post.date}"><span${sameMonth ? ' class="same"' : ''}>${month}월</span> <span${sameDay ? ' class="same"' : ''}>${day}일</span></time><b>${titleOf(post)}</b>${mixed ? `<span class="where">${safe(topicOf(post.topic).name)}</span>` : ''}</a></li>`
  })}</ul>`
}

function cards(inside, mixed) {
  return `<ul class="cards">${each(inside, (post) => {
    const [, month, day] = post.date.split('-').map(Number)
    const front = post.cover ? `<img src="${coverOf(post.cover)}" alt="" loading="lazy">` : post.text ? `<span class="glimpse">${safe(post.text)}</span>` : icon('posts')
    return `<li><a href="${addressOf(post)}"><span class="front">${front}</span><b>${titleOf(post)}</b><span class="about">${mixed ? `<span class="name">${safe(topicOf(post.topic).name)}</span>` : ''}<time datetime="${post.date}">${month}월 ${day}일</time></span></a></li>`
  })}</ul>`
}

function years(posts) {
  const mixed = !place.topic || topicOf(place.topic).children?.length
  const draw = root.dataset.layout === 'cards' ? cards : rows
  return each([...Map.groupBy(posts, yearOf)], ([year, inside]) => `<section class="year"><h3>${year}<span class="unit">년</span></h3>${draw(inside, mixed)}</section>`)
}

function layoutSwitch() {
  const choice = (layout, name, sign) => `<button type="button" data-show="${layout}" aria-label="${name}로 보기" aria-pressed="${root.dataset.layout === layout}">${icon(sign)}</button>`
  return `<div class="layouts" role="group" aria-label="보기 방식">${choice('list', '리스트', 'list')}${choice('cards', '카드', 'grid')}</div>`
}

function topicChips(posts) {
  const count = (id) => posts.filter((post) => within(post, id)).length
  const alive = (list) => list.filter((topic) => count(topic.id))
  const parent = place.topic && parentOf(place.topic)
  const children = parent ? alive(parent.children) : []
  const shown = children.length ? children : alive(topics)
  if (!children.length && shown.length < 2) return ''
  const chip = (id, name) => `<a href="${homeAddress(id ? { topic: id } : { all: true })}" ${id ? `data-topic="${id}"` : 'data-all'} title="${safe(name)}"${place.topic === id ? ' aria-current="page"' : ''}><span class="name">${safe(name)}</span><span class="count">${count(id)}</span></a>`
  return `<nav class="chips" aria-label="${children.length ? '하위 카테고리' : '카테고리 고르기'}">${chip(children.length ? parent.id : '', '전체')}${each(shown, (topic) => chip(topic.id, topic.name))}</nav>`
}

function list(posts, everyPost) {
  const ordered = place.oldest ? posts.toReversed() : posts
  if (!ordered.length) return ''
  const left = ordered.length - place.shown
  const topic = place.topic ? topicOf(place.topic).name : '전체 글'
  const parent = place.topic && parentOf(place.topic)
  const above = !place.topic ? '' : parent.id === place.topic ? `<a class="name" href="${homeAddress({ all: true })}" data-all>전체 글</a>` : `<a class="name" href="${homeAddress({ topic: parent.id })}" data-topic="${parent.id}">${safe(parent.name)}</a>`
  const order = place.oldest ? '오래된순' : '최신순'
  return `<section class="past" aria-labelledby="past-title">
    ${above ? `<p class="path">${above}</p>` : ''}
    <div class="past-head"><h1 id="past-title"><span class="name">${safe(topic)}</span><span class="count">${ordered.length}</span></h1><div class="tools"><button type="button" class="sort" data-sort aria-label="정렬: ${order}">${icon('sort')}<span>${order}</span></button>${layoutSwitch()}</div></div>
    ${topicChips(everyPost)}
    ${years(ordered.slice(0, place.shown))}
    ${left > 0 ? `<a class="next" href="#" data-next>${Math.min(left, BATCH)}편 더 보기<span class="count">${left}편 남음</span></a>` : ''}
  </section>`
}

function show() {
  const chosen = Object.fromEntries(new FormData(form))
  const posts = postsOf(chosen.amount, chosen.lead)
  if (place.topic && !posts.some((post) => parentOf(place.topic) && within(post, place.topic))) Object.assign(place, start)
  const inTopic = posts.filter((post) => within(post, place.topic))
  const atHome = !place.topic && !place.all
  drawNav(posts, { page: place.topic, view: atHome ? 'home' : place.all ? 'all' : '' })
  stage.innerHTML = `<div class="page">
    <main>${atHome ? dashboard(posts) : list(inTopic, posts)}</main>
    <footer>Artisan으로 만든 블로그</footer></div>`
  stage.querySelector('.record-scroll')?.scrollTo(1e6, 0)
  const chips = stage.querySelector('.chips')
  const chosenChip = chips?.querySelector('[aria-current]')
  if (chosenChip) chips.scrollLeft = chosenChip.offsetLeft - (chips.clientWidth - chosenChip.offsetWidth) / 2
  const state = new URLSearchParams({ ...chosen, ...frame() })
  for (const [name, value] of Object.entries(place)) if (value && value !== start[name]) state.set(name, value)
  history.replaceState(null, '', `?${state}`)
}

restore(form)
root.dataset.tone = form.elements.tone.value
Object.assign(place, {
  all: asked.has('all') || (asked.has('oldest') && !asked.has('topic')),
  topic: asked.get('topic') ?? '',
  oldest: asked.has('oldest'),
  shown: Number(asked.get('shown')) || BATCH,
})

form.addEventListener('change', (event) => {
  root.dataset.tone = form.elements.tone.value
  if (event.target.name === 'tone') return show()
  Object.assign(place, start)
  show()
  scrollTo(0, 0)
})

const actions = {
  home: () => Object.assign(place, start),
  all: () => Object.assign(place, start, { all: true, oldest: place.oldest }),
  view: (view) => (recordView = view),
  show: (layout) => (root.dataset.layout = layout),
  topic: (topic) => Object.assign(place, start, { topic, oldest: place.oldest }),
  sort: () => Object.assign(place, { oldest: !place.oldest, shown: BATCH }),
  next: () => Object.assign(place, { shown: place.shown + BATCH }),
}

document.addEventListener('click', (event) => {
  const target = event.target.closest('a, button')
  const [[action, value] = []] = Object.entries(target?.dataset ?? {})
  if (!actions[action]) return
  event.preventDefault()
  const before = place.shown
  const area = stage.contains(target) ? stage : document
  actions[action](value)
  show()
  const again = action === 'next' ? stage.querySelectorAll('.year a')[before] : area.querySelector(`.chips [data-${action}${value ? `="${value}"` : ''}]`) ?? area.querySelector(`[data-${action}${value ? `="${value}"` : ''}]`)
  again?.focus({ preventScroll: true })
  if (!['home', 'all', 'topic'].includes(action)) return
  if (root.hasAttribute('data-drawer')) toggleMenu()
  scrollTo(0, 0)
})

show()
