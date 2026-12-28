const signs = {
  private: { name: '나만 보기', sign: 'lock' },
  public: { name: '블로그 공개', sign: 'globe' },
  changed: { name: '고친 내용은 나만', sign: 'pen' },
}
const mark = (post) => {
  const now = stateOf(post)
  return now === 'private' ? '' : `<i class="mark-${now}" title="${signs[now].name}"></i>`
}

function mySide() {
  const now = (on) => (on ? ' aria-current="page"' : '')
  const count = (id) => state.posts.filter((post) => within(post, id)).length
  const page = (post, deep) => `<li><a href="#" class="side-row page-row" data-go="${post.id}" data-deep="${deep}"${now(state.at === post.id)}><span class="name">${titleOf(post)}</span>${mark(post)}</a></li>`
  const branch = (shelf, deep) => {
    const open = state.open.has(shelf.id)
    const own = newest(state.posts.filter((post) => post.shelf === shelf.id))
    const some = own.slice(0, 6)
    const holds = here() && !own.includes(some.find((post) => post.id === state.at)) && here().shelf === shelf.id ? [here()] : []
    return `<li><div class="shelf-row" data-deep="${deep}"><button type="button" class="fold" data-do="fold" data-id="${shelf.id}" aria-expanded="${open}" aria-label="${safe(shelf.name)} ${open ? '접기' : '펼치기'}">${icon('right', 15)}</button><a href="#" class="side-row" data-moves="shelf-${shelf.id}" data-go="${shelf.id}"${now(state.at === shelf.id)}><span class="name">${safe(shelf.name)}</span><span class="count">${count(shelf.id) || ''}</span></a><button type="button" class="add-page" data-do="write" data-shelf="${shelf.id}" aria-label="${safe(shelf.name)}에 새 글">${icon('plus', 16)}</button></div>
      ${open ? `<ul>${each(shelf.children ?? [], (child) => branch(child, deep + 1))}${each([...some, ...holds.filter((post) => !some.includes(post))], (post) => page(post, deep + 1))}${own.length > some.length ? `<li><a href="#" class="side-row page-row all-row" data-go="${shelf.id}" data-deep="${deep + 1}"><span class="name">${own.length}편 모두 보기</span></a></li>` : ''}</ul>` : ''}</li>`
  }
  return `<aside class="side" aria-label="내 글">
    <div class="side-head"><a class="who" href="#" data-go="home"><img class="mark" src="${blog.face}" alt=""><b>${safe(blog.name)}</b></a></div>
    <div class="side-top"><button type="button" class="side-row write" data-do="write" data-shelf="">${icon('pen')}<span class="name">글쓰기</span></button><button type="button" class="side-row" data-do="find">${icon('search')}<span class="name">찾기</span><kbd>${KEY.find}</kbd></button></div>
    <div class="side-scroll"><nav aria-label="내 글">
      <a class="side-row" data-moves="home" href="#" data-go="home"${now(state.at === 'home')}>${icon('home')}<span class="name">홈</span></a>
      <a class="side-row" data-moves="all" href="#" data-go="all"${now(state.at === 'all')}>${icon('posts')}<span class="name">전체 글</span><span class="count">${state.posts.length || ''}</span></a>
      <a class="side-row" href="#" data-go="${NONE}"${now(state.at === NONE)}>${icon('tray')}<span class="name">미분류</span><span class="count">${count(NONE) || ''}</span></a>
      <div class="shelf-row flat"><a class="side-row" href="#" data-go="${IDEAS}"${now(state.at === IDEAS)}>${icon('idea')}<span class="name">영감</span><span class="count">${state.ideas.length || ''}</span></a><button type="button" class="add-page" data-do="jot" aria-label="영감 모으기" title="영감 모으기 ${KEY.jot}">${icon('plus', 16)}</button></div></nav>
      <p class="side-label">카테고리</p><ul class="my-tree">${each(shelves, (shelf) => branch(shelf, 0))}</ul></div>
    <div class="side-foot"><a class="side-row" href="#" data-go="${TRASH}"${now(state.at === TRASH)}>${icon('trash')}<span class="name">휴지통</span><span class="count">${state.trash.length || ''}</span></a><button type="button" class="icon-button" data-do="later" data-name="설정" aria-label="설정" title="설정">${icon('gear')}</button></div></aside>`
}

const postRow = (post, more = '') => `<li data-moves="post-${post.id}"><a href="#" data-go="${post.id}"><span class="what"><b>${titleOf(post)}</b><span class="excerpt">${safe(firstWords(post))}</span></span>${stateOf(post) === 'private' ? '' : `<span class="sign ${stateOf(post)}">${icon(signs[stateOf(post)].sign, 14)}${stateOf(post) === 'changed' ? `${changesOf(post).count}곳 고침` : '블로그 공개'}</span>`}<time>${ago(post.at)}</time></a>${more}</li>`

function myHome() {
  const all = newest(state.posts)
  const changed = all.filter((post) => stateOf(post) === 'changed')
  const drafts = all.filter((post) => !post.out)
  if (!all.length) return `<div class="first"><h1>첫 글을 써 볼까요?</h1><p>쓴 글은 나만 봅니다. 마음에 드는 글만 골라 블로그에 내보내세요.</p><button type="button" class="button main-button" data-do="write" data-shelf="">${icon('pen')}글쓰기</button></div>`
  return `<header class="tally"><h1>이어서 쓰기</h1><p>나만 보는 글 ${drafts.length}편<i></i><button type="button" data-do="lens" data-lens="reader">블로그에 ${all.length - drafts.length}편</button></p></header>
    <ul class="my-rows">${each(drafts.slice(0, 5), (post) => postRow(post))}</ul>
    ${changed.length ? `<section class="block"><div class="block-head"><h2>독자가 아직 모르는 수정</h2></div><ul class="my-rows">${each(changed.slice(0, 5), (post) => postRow(post, `<button type="button" class="see" data-do="see" data-id="${post.id}">달라진 점</button>`))}</ul></section>` : ''}
    <section class="block"><div class="block-head"><h2>블로그에 있는 글</h2><button type="button" class="quiet" data-do="lens" data-lens="reader">독자 화면으로 보기</button></div><ul class="my-rows">${each(all.filter((post) => stateOf(post) === 'public').slice(0, 4), (post) => postRow(post))}</ul></section>`
}

function myList() {
  const pool = newest(state.at === 'all' ? state.posts : state.posts.filter((post) => within(post, state.at)))
  const kinds = { all: '모두', private: '나만 보기', public: '블로그 공개', changed: '고친 글' }
  const some = state.only === 'all' ? pool : pool.filter((post) => stateOf(post) === state.only)
  return `<div class="list-head"><div class="list-title"><h1 class="name">${state.at === 'all' ? '전체 글' : safe(shelfName(state.at))}</h1><span class="count">${pool.length}</span></div></div>
    <nav class="kinds" aria-label="상태로 고르기">${each(Object.entries(kinds), ([only, name]) => `<button type="button" data-do="only" data-only="${only}" aria-pressed="${state.only === only}">${['public', 'changed'].includes(only) ? `<i class="mark-${only}"></i>` : ''}${name}<span class="count">${only === 'all' ? '' : pool.filter((post) => stateOf(post) === only).length || ''}</span></button>`)}</nav>
    ${some.length ? `<ul class="my-rows">${each(some.slice(0, 60), (post) => postRow(post))}</ul>` : '<p class="empty">여기에는 아직 글이 없어요.</p>'}`
}

function trashPage() {
  return `<div class="list-head"><div class="list-title"><h1 class="name">휴지통</h1><span class="count">${state.trash.length}</span></div></div>
    <p class="trash-hint">30일이 지나면 완전히 지워집니다.</p>
    ${state.trash.length ? `<ul class="trashed">${each(state.trash, ({ post, idea, left }, at) => `<li>${icon(post ? 'posts' : 'idea')}<span class="what"><b>${post ? titleOf(post) : '영감'}</b>${safe(post ? firstWords(post) : idea.text || idea.name)}</span><time>${left}일 남음</time><button type="button" class="soft" data-do="restore" data-id="${at}">${icon('back', 16)}되돌리기</button></li>`)}</ul>` : '<p class="empty">휴지통이 비어 있어요.</p>'}`
}

const myPage = () => (isPost() ? writePage(here()) : `<main class="page my-page">${state.at === 'home' ? myHome() : state.at === IDEAS ? ideasPage() : state.at === TRASH ? trashPage() : myList()}</main>`)

Object.assign(acts, {
  restore({ id }) {
    const [{ post, idea }] = state.trash.splice(Number(id), 1)
    if (post) state.posts.push(post)
    else state.ideas.unshift(idea)
    say(post ? '글을 되돌렸어요' : '영감을 되돌렸어요')
    draw()
  },
  only({ only }) {
    state.only = only
    draw()
  },
  see({ id }) {
    go(id, 'reader')
    acts.show({ show: 'between' })
  },
})
