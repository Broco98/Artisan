function readerSide() {
  const posts = outPosts()
  const now = (on, kind = 'page') => (on ? ` aria-current="${kind}"` : '')
  const count = (id) => posts.filter((post) => within(post, id)).length
  const held = isPost() ? (here().out ?? here()).shelf : state.at
  const row = (shelf) => `<a class="side-row" data-moves="shelf-${shelf.id}" href="#" data-go="${shelf.id}"${now(state.at === shelf.id)}${now(isPost() && held === shelf.id, 'true')}><span class="name">${safe(shelf.name)}</span> <span class="count">${count(shelf.id)}</span></a>`
  const tree = shelves.filter((shelf) => count(shelf.id))
  return `<aside class="side" aria-label="사이드바">
    <div class="side-head"><a class="who" href="#" data-go="home"><img class="mark" src="${blog.face}" alt=""><b>${safe(blog.name)}</b></a></div>
    <div class="side-scroll"><nav aria-label="블로그"><a class="side-row" data-moves="home" href="#" data-go="home"${now(state.at === 'home')}>${icon('home')}<span class="name">홈</span></a><a class="side-row" data-moves="all" href="#" data-go="all"${now(state.at === 'all')}>${icon('posts')}<span class="name">전체 글</span> <span class="count">${posts.length}</span></a></nav>
      ${tree.length ? `<p class="side-label">카테고리</p><nav class="tree" aria-label="카테고리"><ul>${each(tree, (shelf) => {
        const children = shelf.children.filter((child) => count(child.id))
        return children.length ? `<li><details${[shelf, ...children].some((one) => one.id === held) ? ' open' : ''}><summary>${row(shelf)}<span class="fold-mark">${icon('right', 16)}</span></summary><ul>${each(children, (child) => `<li>${row(child)}</li>`)}</ul></details></li>` : `<li>${row(shelf)}</li>`
      })}</ul></nav>` : ''}</div>
    <div class="side-foot"><span class="made">Artisan으로 만든 블로그</span></div></aside>`
}

const lineOf = (post) => `<li${state.fresh === post.id ? ' data-fresh' : ''}><a href="#" data-go="${post.id}"><b>${titleOf(post)}</b><span class="name">${safe(shelfName(post.shelf))}</span><time>${dateOf(post.at)}</time></a></li>`

function record(posts) {
  const cells = Array.from({ length: 371 }, (_, at) => {
    const day = new Date().setHours(0, 0, 0, 0) - (370 - at) * DAY
    const wrote = state.posts.some((post) => new Date(post.at).setHours(0, 0, 0, 0) === day)
    return `<i class="level-${wrote ? 4 : posts.length && (at * 7919) % 11 < 3 ? (at % 3) + 1 : 0}"></i>`
  })
  return `<section class="block writing-record"><div class="block-head"><h2>글쓰기 기록</h2></div><div class="record-scroll"><div class="record" style="--weeks: 53"><div class="record-cells">${cells.join('')}</div></div></div></section>`
}

function readerHome() {
  const posts = outPosts()
  const front = state.front.map((id) => posts.find((post) => post.id === id)).filter(Boolean)
  const tools = (post, at) => `<span class="owner"><button type="button" class="icon-button" data-do="front-move" data-id="${post.id}" data-step="-1" aria-label="위로"${at ? '' : ' disabled'}>${icon('up', 16)}</button><button type="button" class="icon-button" data-do="front-move" data-id="${post.id}" data-step="1" aria-label="아래로"${at < front.length - 1 ? '' : ' disabled'}>${icon('down', 16)}</button><button type="button" class="icon-button" data-do="front-drop" data-id="${post.id}" aria-label="앞에서 내리기">${icon('close', 16)}</button></span>`
  return `<main class="page reader-page"><header class="profile"><img class="mark" src="${blog.face}" alt=""><h1>${safe(blog.name)}</h1><p class="intro">${safe(blog.intro)}</p><button type="button" class="owner-chip" data-do="later" data-name="프로필 편집">${icon('pen', 14)}프로필 편집</button></header>
    <dl class="blog-info"><div><dt>발행한 글</dt><dd>${posts.length}편</dd></div><div><dt>글 쓴 날 (1년)</dt><dd>${posts.length ? 61 : 0}일</dd></div><div><dt>다 읽는 데</dt><dd>${Math.max(posts.length, 0)}분</dd></div><div><dt>첫 글</dt><dd>${posts.length ? dateOf(posts.at(-1).at) : '–'}</dd></div><div><dt>최장 연속 발행</dt><dd>${posts.length ? 6 : 0}주</dd></div><div><dt>지금 연속 발행</dt><dd>${posts.length ? 2 : 0}주</dd></div></dl>
    ${record(posts)}
    ${posts.length ? `<section class="block leading"><div class="block-head"><h2>먼저 읽을 글</h2>${front.length < 3 ? `<button type="button" class="owner-chip" data-do="front-add">${icon('plus', 14)}앞에 세울 글</button>` : ''}</div>${front.length ? `<ul class="lines">${each(front, (post, at) => lineOf(post).replace('</li>', `${tools(post, front.indexOf(post))}</li>`))}</ul>` : '<p class="owner-hint">처음 온 독자에게 권할 글을 세 편까지 세울 수 있어요. 비워 두면 이 자리는 독자에게 보이지 않습니다.</p>'}</section>` : ''}
    <section class="block home-recent"><div class="block-head"><h2>최근 글</h2>${posts.length > 5 ? `<a class="quiet" href="#" data-go="all">전체 글 ${posts.length}편 보기</a>` : ''}</div>${posts.length ? `<ul class="lines">${each(posts.slice(0, 5), (post) => lineOf(post).replace('<li', `<li data-moves="post-${post.id}"`))}</ul>` : '<p class="empty">아직 공개한 글이 없어요.</p>'}</section></main>`
}

function readerList() {
  const posts = outPosts().filter((post) => state.at === 'all' || within(post, state.at))
  const parent = parentOf(state.at)
  return `<main class="page reader-page">${parent ? `<p class="path"><a class="name" href="#" data-go="${parent.id}">${safe(parent.name)}</a></p>` : ''}<div class="list-head"><div class="list-title"><h1 class="name">${state.at === 'all' ? '전체 글' : safe(shelfName(state.at))}</h1><span class="count">${posts.length}</span></div></div>
    ${posts.length ? `<div class="post-list"><ul>${each(posts.slice(0, 60), (post) => `<li class="post-item" data-moves="post-${post.id}"><a href="#" data-go="${post.id}"><h2>${titleOf(post)}</h2><span class="where">${safe(shelfName(post.shelf))}</span><time>${dateOf(post.at)}</time></a></li>`)}</ul></div>` : '<p class="empty">아직 공개한 글이 없어요.</p>'}</main>`
}

function headingsOf(body) {
  return blocksOf(body).filter((block) => ['H2', 'H3'].includes(block.tag)).map((block, at) => ({ name: block.text, deep: block.tag === 'H3', id: `part-${at}` }))
}
const contents = (body) => {
  const parts = headingsOf(body)
  return { parts, links: each(parts, (part) => `<a href="#${part.id}"${part.deep ? ' class="deep"' : ''}>${safe(part.name)}</a>`) }
}
function withAnchors(body) {
  let at = 0
  return body.replace(/<(h[23])>/g, (_, tag) => `<${tag} id="part-${at++}">`)
}
function postFrame({ meta, title, body, contentsOf, className, cover, coverNote = '', corner = '', after = '' }) {
  const { parts, links } = contents(contentsOf)
  return `<main class="page reading ${className}"><article class="post"><header><div class="headline"><div class="post-meta">${meta}</div>${corner}</div>${title}${coverNote ? `<p class="cover-note"><span class="kind">${coverNote}</span></p>` : ''}${cover ? `<img class="post-cover" src="${coverOf(cover)}" alt="">` : ''}</header>
    ${parts.length ? `<details class="contents-fold"><summary>차례 <span class="count">${parts.length}</span>${icon('down', 16)}</summary><nav aria-label="차례">${links}</nav></details>` : ''}
    ${body}${after}</article><aside class="contents"><nav aria-label="차례">${links}</nav></aside></main>`
}

function shownBetween(post) {
  const { steps } = changesOf(post)
  return each(steps, ({ kind, was, now }) => {
    if (kind === 'same') return now.outer
    if (kind === 'changed') return `<${now.tag.toLowerCase()} class="is-changed">${wordsBetween(was.text, now.text)}</${now.tag.toLowerCase()}>`
    return `<div class="is-${kind}"><span class="kind">${kind === 'came' ? '더함' : '뺌'}</span>${(now ?? was).outer}</div>`
  })
}

const LONG = 40
const longTitle = (title) => ([...title].length > LONG ? ' long' : '')

function readerPost(post) {
  const between = state.show === 'between' && stateOf(post) === 'changed'
  const seen = state.show === 'out' && post.out ? post.out : post
  const parent = parentOf(seen.shelf)
  const path = [parent, shelfOf(seen.shelf)].filter(Boolean)
  const title = between && post.title !== post.out.title ? wordsBetween(post.out.title, post.title) : titleOf(seen)
  const others = outPosts().filter((other) => other.id !== post.id && other.shelf === seen.shelf).slice(0, 4)
  const line = outPosts()
  const at = line.findIndex((other) => other.id === post.id)
  const step = (other, rel, name) => (other ? `<a rel="${rel}" href="#" data-go="${other.id}"><small>${name}</small><b>${titleOf(other)}</b></a>` : '')
  const steps = at < 0 || line.length < 2 ? '' : `<nav class="steps" aria-label="이전 글과 다음 글">${step(line[at + 1], 'prev', '이전 글')}${step(line[at - 1], 'next', '다음 글')}</nav>`
  return postFrame({
    className: 'reader-page',
    meta: `<span class="post-path"${between && post.shelf !== post.out.shelf ? ` data-moved><del>${safe(shelfName(post.out.shelf))}</del> ` : '>'}${path.length ? path.map((shelf) => `<a class="name" href="#" data-go="${shelf.id}">${safe(shelf.name)}</a>`).join(' <span aria-hidden="true">›</span> ') : '<span class="missing">카테고리를 고르세요</span>'}</span> <time>${dateOf(post.out ? post.out.at : Date.now(), true)}</time> <span>${reading(seen.body)}</span>${seen.again && dateOf(seen.again) !== dateOf(seen.at) ? ` <span>${dateOf(seen.again)} 고침</span>` : ''}`,
    cover: seen.cover,
    coverNote: between && post.cover !== post.out.cover ? (!post.cover ? '표지 뺌' : post.out.cover ? '표지 바꿈' : '표지 더함') : '',
    corner: post.out ? `<button type="button" class="icon-button" data-do="copy" data-id="${post.id}" aria-label="주소 복사" title="주소 복사">${icon('link')}</button>` : '',
    title: `<h1 class="post-title${longTitle(seen.title)}">${title}</h1>`,
    body: `<div class="post-body">${between ? shownBetween(post) : withAnchors(seen.body)}</div>`,
    contentsOf: seen.body,
    after: others.length || steps ? `<footer class="post-end">${others.length ? `<section class="others"><div class="others-head"><h2><a class="name" href="#" data-go="${seen.shelf}">${safe(shelfName(seen.shelf))}</a><span class="rest">의 다른 글</span></h2></div><ul>${each(others, (other) => `<li><a href="#" data-go="${other.id}"><b>${titleOf(other)}</b><time>${dateOf(other.at)}</time></a></li>`)}</ul></section>` : ''}${steps}</footer>` : '',
  })
}

function readerNote() {
  const post = here()
  if (!post) return ''
  const now = stateOf(post)
  if (state.fresh === post.id) return `<aside class="reader-note" data-fresh><span class="says">${icon('check', 16)}블로그에 올라갔어요</span><button type="button" data-do="copy" data-id="${post.id}">주소 복사</button><button type="button" data-go="home">블로그 홈에서 보기</button></aside>`
  if (now === 'private') return `<aside class="reader-note"><span class="says">${icon('lock', 16)}독자는 아직 이 글을 볼 수 없어요. 발행하면 이렇게 보입니다.</span></aside>`
  if (now === 'public') return ''
  const face = (show, name) => `<button type="button" data-do="show" data-show="${show}" aria-pressed="${state.show === show}">${name}</button>`
  return `<aside class="reader-note"><span class="says">${state.show === 'out' ? '지금 독자가 보는 글' : state.show === 'now' ? '다시 발행하면 이렇게' : `${changesOf(post).count}곳이 달라집니다`}</span><span class="faces" role="group" aria-label="볼 글">${face('out', '공개된 글')}${face('now', '고친 글')}${face('between', '달라진 점')}</span>${state.show === 'between' && changesOf(post).count > 1 ? `<span class="steps-between"><button type="button" class="icon-button" data-do="next-change" data-step="-1" aria-label="앞의 달라진 점">${icon('up', 16)}</button><button type="button" class="icon-button" data-do="next-change" data-step="1" aria-label="다음 달라진 점">${icon('down', 16)}</button></span>` : ''}</aside>`
}

const readerPage = () => (isPost() ? readerPost(here()) : state.at === 'home' ? readerHome() : readerList())

Object.assign(acts, {
  'next-change'({ step }) {
    const places = [...shell.querySelectorAll('[data-moved], .post-title:has(ins, del), .cover-note, .is-changed, .is-came, .is-gone')]
    if (!places.length) return
    state.change = (state.change + Number(step) + places.length) % places.length
    places.forEach((place, at) => place.toggleAttribute('data-now', at === state.change))
    const spot = places[state.change].getBoundingClientRect()
    if (spot.top < 80 || spot.bottom > innerHeight - 110) places[state.change].scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' })
    const says = shell.querySelector('.reader-note .says')
    if (says) says.textContent = `달라진 점 ${state.change + 1} / ${places.length}`
  },
  show({ show }) {
    const top = scrollY
    state.show = show
    draw()
    scrollTo(0, top)
    if (show === 'between') {
      state.change = -1
      acts['next-change']({ step: 1 })
    }
  },
  'front-add': () => openFind('front'),
  'front-drop'({ id }) {
    state.front = state.front.filter((one) => one !== Number(id))
    draw()
  },
  'front-move'({ id, step }) {
    const at = state.front.indexOf(Number(id))
    state.front.splice(at, 1)
    state.front.splice(at + Number(step), 0, Number(id))
    draw()
  },
  copy({ id }) {
    navigator.clipboard?.writeText(`https://${addressOf(id)}`).catch(() => {})
    say('주소를 복사했어요')
  },
})
