const root = document.documentElement
const toast = document.getElementById('toast')
const LONG_TITLE = 40
const COVERS = ['forest', 'lake', 'sea', 'sunset']
let blog, topics

const leads = {
  plain: {},
  long: { title: '운영 중인 데이터베이스의 인덱스를 바꾸다가 두 시간 동안 멈춘 일과 그 뒤에 배포 절차, 알림 기준, 되돌리는 순서를 처음부터 다시 정한 과정을 빠짐없이 적은 아주 긴 기록 (1편부터 3편까지 합본)' },
  address: {
    title: 'https://github.com/launchbadge/sqlx/issues/3150#issuecomment-2024099231',
    text: 'error[E0277]: the trait bound `chrono::NaiveDate: sqlx::Type<sqlx::Postgres>` is not satisfied 라는 말이 나와서 처음에는 타입을 잘못 적은 줄 알았는데 알고 보니 기능 이름 하나를 빠뜨린 것이었고 그걸 찾는 데 반나절이 걸렸으며 그 사이에 관계없는 파일을 일곱 개나 고쳤다가 모두 되돌렸고 결국 설정 파일의 한 줄만 바꾸면 되는 일이었다는',
  },
  blank: { title: '' },
}

const icons = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/>',
  sort: '<path d="M7 4v16M3 16l4 4 4-4M13 6h8M13 12h6M13 18h4"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  home: '<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
  posts: '<path d="M5 6h14M5 12h14M5 18h9"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  panel: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>',
  next: '<path d="m9 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
}
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`
const safe = (text) => text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`)
const each = (list, draw) => list.map(draw).join('')

const parentOf = (id) => topics.find((topic) => topic.id === id || topic.children.some((child) => child.id === id))
const topicOf = (id) => topics.flatMap((topic) => [topic, ...topic.children]).find((topic) => topic.id === id)
const within = (post, topic) => !topic || post.topic === topic || parentOf(post.topic).id === topic
const yearOf = (post) => post.date.slice(0, 4)
const titleOf = (post) => (post.title.trim() ? safe(post.title) : '<span class="untitled">제목 없음</span>')
const listDate = ({ date }) => {
  const [year, month, day] = date.split('-').map(Number)
  return `<time datetime="${date}">${year === 2026 ? '' : `${year}년 `}${month}월 ${day}일</time>`
}
const minutesOf = ({ minutes }) => {
  if (minutes < 60) return `${minutes}분`
  return minutes % 60 ? `${Math.floor(minutes / 60)}시간 ${minutes % 60}분` : `${minutes / 60}시간`
}
const isLong = (post) => [...post.title].length > LONG_TITLE
const dateOf = (post) => {
  const [year, month, day] = post.date.split('-').map(Number)
  return `<time datetime="${post.date}">${year}. ${month}. ${day}.</time>`
}
const pathOf = (post) => [...new Set([parentOf(post.topic), topicOf(post.topic)])]

function postsOf(amount, lead) {
  const source = amount === 'messy' ? many : few
  blog = source.blog
  topics = source.topics
  return source.posts
    .slice(0, amount === 'messy' ? undefined : Number(amount))
    .map((post, place) => ({ ...post, ...(place ? {} : leads[lead]), place, cover: place % 5 === 1 ? COVERS[place % COVERS.length] : '' }))
}

const coverOf = (name) => `../../apps/server/static/covers/${name}.svg`

const nearEnd = new IntersectionObserver((seen) => seen.some(({ isIntersecting }) => isIntersecting) && loadMore(), { rootMargin: '600px' })
function watchEnd(area) {
  nearEnd.disconnect()
  const end = area.querySelector('[data-end]')
  if (end) nearEnd.observe(end)
}

function themeButton() {
  const dark = root.dataset.theme === 'dark'
  return `<button type="button" class="round" data-flip aria-label="${dark ? '밝은 테마로 바꾸기' : '어두운 테마로 바꾸기'}">${icon(dark ? 'sun' : 'moon')}</button>`
}

function say(text) {
  ;(document.querySelector('.window[open]') ?? document.body).append(toast)
  toast.textContent = text
  toast.classList.add('on')
  clearTimeout(toast.timer)
  toast.timer = setTimeout(() => toast.classList.remove('on'), 2500)
}

const asked = new URLSearchParams(location.search)
root.dataset.nav = asked.get('nav') === 'closed' ? 'closed' : 'open'
root.dataset.layout = asked.get('layout') === 'cards' ? 'cards' : 'list'
root.dataset.made = asked.get('made') ?? 'side'
root.dataset.theme = asked.get('theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
const restore = (form) => {
  for (const select of form.querySelectorAll('select')) {
    if ([...select.options].some((option) => option.value === asked.get(select.name))) select.value = asked.get(select.name)
  }
}

const side = document.getElementById('side')
const bar = document.getElementById('bar')
const main = document.getElementById('main')
const wide = matchMedia('(min-width: 960px)')
const unfolded = new Set()
let marked

const frame = () => ({ theme: root.dataset.theme, tone: root.dataset.tone, nav: root.dataset.nav, layout: root.dataset.layout, made: root.dataset.made })
const homeAddress = (more = {}) => `../blog-home/index.html?${new URLSearchParams({ ...carried(), ...frame(), ...more })}`

const madeWith = () => '<a href="#" data-outside>Artisan으로 만든 블로그</a>'
const madeLine = () => (root.dataset.made === 'side' ? '' : `<footer class="made"><span class="name">${safe(blog.name)}</span>${madeWith()}</footer>`)

const mark = () => `<span class="mark" aria-hidden="true">${safe([...blog.name][0].toUpperCase())}</span>`

function topicRow(topic, count, { page, holds }) {
  const now = topic.id === page ? ' aria-current="page"' : topic.id === holds ? ' aria-current="true"' : ''
  return `<a class="row" href="${homeAddress({ topic: topic.id })}" data-topic="${topic.id}" title="${safe(topic.name)}"${now}><span class="name">${safe(topic.name)}</span><span class="count">${count}</span></a>`
}

function topicTree(posts, at) {
  const count = (id) => posts.filter((post) => within(post, id)).length
  return each(topics.filter((topic) => count(topic.id)), (topic) => {
    const children = topic.children.filter((child) => count(child.id))
    const open = unfolded.has(topic.id)
    const row = topicRow(topic, count(topic.id), at)
    if (!children.length) return `<li>${row}</li>`
    return `<li>${row}<button type="button" class="fold-topic" data-unfold="${topic.id}" aria-expanded="${open}" aria-label="${safe(topic.name)} 하위 카테고리">${icon('next')}</button>
      <ul${open ? '' : ' hidden'}>${each(children, (child) => `<li>${topicRow(child, count(child.id), at)}</li>`)}</ul></li>`
  })
}

const sites = {
  github: { name: 'GitHub', logo: 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z' },
  threads: { name: 'Threads', logo: 'M6.321 6.016c-.27-.18-1.166-.802-1.166-.802.756-1.081 1.753-1.502 3.132-1.502.975 0 1.803.327 2.394.948s.928 1.509 1.005 2.644q.492.207.905.484c1.109.745 1.719 1.86 1.719 3.137 0 2.716-2.226 5.075-6.256 5.075C4.594 16 1 13.987 1 7.994 1 2.034 4.482 0 8.044 0 9.69 0 13.55.243 15 5.036l-1.36.353C12.516 1.974 10.163 1.43 8.006 1.43c-3.565 0-5.582 2.171-5.582 6.79 0 4.143 2.254 6.343 5.63 6.343 2.777 0 4.847-1.443 4.847-3.556 0-1.438-1.208-2.127-1.27-2.127-.236 1.234-.868 3.31-3.644 3.31-1.618 0-3.013-1.118-3.013-2.582 0-2.09 1.984-2.847 3.55-2.847.586 0 1.294.04 1.663.114 0-.637-.54-1.728-1.9-1.728-1.25 0-1.566.405-1.967.868ZM8.716 8.19c-2.04 0-2.304.87-2.304 1.416 0 .878 1.043 1.168 1.6 1.168 1.02 0 2.067-.282 2.232-2.423a6.2 6.2 0 0 0-1.528-.161' },
}
const outsideLink = (site) => `<a href="#" data-outside><svg class="logo" viewBox="0 0 16 16" aria-hidden="true"><path d="${sites[site].logo}"/></svg>${sites[site].name}</a>`

function drawNav(posts, at) {
  const chosen = at.page || at.holds
  const place = (name, words, sign, address, count = '') => `<a class="row" href="${address}" data-${name}${at.view === name ? ' aria-current="page"' : ''}>${icon(sign)}<span class="name">${words}</span>${count === '' ? '' : `<span class="count">${count}</span>`}</a>`
  if (chosen && chosen !== marked) unfolded.add(parentOf(chosen).id)
  const moved = chosen !== marked
  marked = chosen
  const scrolled = side.querySelector('.side-scroll')?.scrollTop ?? 0
  const tree = topicTree(posts, at)
  side.innerHTML = `<div class="side-head"><a class="who" href="${homeAddress()}" data-home>${mark()}<b>${safe(blog.name)}</b></a><button type="button" class="round" data-menu aria-label="메뉴 닫기">${icon('panel')}</button></div>
    <div class="side-scroll">
      ${place('home', '홈', 'home', homeAddress())}${place('all', '전체 글', 'posts', homeAddress({ all: true }), posts.length)}
      ${tree ? `<h2 class="side-label" id="topics-title">카테고리</h2><ul class="tree" aria-labelledby="topics-title">${tree}</ul>` : ''}
    </div>
    <div class="side-foot">${root.dataset.made === 'side' ? `<p class="made-side">${madeWith()}</p>` : ''}${themeButton()}</div>`
  bar.innerHTML = `<button type="button" class="round" data-menu aria-label="메뉴 열기">${icon('menu')}</button><a class="name" href="${homeAddress()}" data-home>${safe(blog.name)}</a>`
  const scroller = side.querySelector('.side-scroll')
  scroller.scrollTop = scrolled
  if (moved) keepInSight(scroller)
}

function keepInSight(scroller) {
  const row = scroller.querySelector('.tree [aria-current]')
  if (!row) return
  const inside = scroller.getBoundingClientRect()
  const { top, bottom } = row.getBoundingClientRect()
  if (top < inside.top || bottom > inside.bottom) scroller.scrollTop += top - inside.top - inside.height / 3
}

function drawer(open) {
  root.toggleAttribute('data-drawer', open)
  main.inert = open
}

function toggleMenu() {
  if (wide.matches) {
    root.dataset.nav = root.dataset.nav === 'closed' ? 'open' : 'closed'
    show()
  } else drawer(!root.hasAttribute('data-drawer'))
  const shown = wide.matches ? root.dataset.nav === 'open' : root.hasAttribute('data-drawer')
  const opener = [side, bar].flatMap((area) => [...area.querySelectorAll('[data-menu]')]).find((button) => button.checkVisibility())
  ;(shown ? side.querySelector('[data-menu]') : opener).focus({ preventScroll: true })
}

document.addEventListener('click', (event) => {
  const { dataset } = event.target.closest('[data-menu], [data-unfold], [data-flip], [data-outside]') ?? {}
  if (!dataset) return
  if ('menu' in dataset) toggleMenu()
  if ('unfold' in dataset) {
    const button = event.target.closest('button')
    const open = !unfolded.has(dataset.unfold)
    unfolded[open ? 'add' : 'delete'](dataset.unfold)
    button.setAttribute('aria-expanded', open)
    button.nextElementSibling.hidden = !open
  }
  if ('flip' in dataset) {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
    show()
    side.querySelector('[data-flip]').focus({ preventScroll: true })
  }
  if ('outside' in dataset) {
    event.preventDefault()
    say('시안이라 연결하지 않았습니다.')
  }
})
addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && root.hasAttribute('data-drawer')) toggleMenu()
})
wide.addEventListener('change', () => drawer(false))
