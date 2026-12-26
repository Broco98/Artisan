const slash = document.getElementById('slash')
const kinds = [
  { name: '제목 1', letter: 'H1', words: 'heading 제목1', html: '<h2><br></h2>' },
  { name: '제목 2', letter: 'H2', words: 'heading 제목2', html: '<h3><br></h3>' },
  { name: '글머리 목록', letter: '•', words: 'list 목록', html: '<ul><li><br></li></ul>' },
  { name: '번호 목록', letter: '1.', words: 'list 목록', html: '<ol><li><br></li></ol>' },
  { name: '인용', letter: '"', words: 'quote', html: '<blockquote><p><br></p></blockquote>' },
  { name: '콜아웃', letter: '!', words: 'callout', html: '<aside data-callout><p><br></p></aside>' },
  { name: '코드', letter: '</>', words: 'code', html: '<div data-code-block><div data-code-head contenteditable="false"><span data-code-language>코드</span></div><pre><code><br></code></pre></div>' },
  { name: '구분선', letter: '—', words: 'line', html: '<hr>' },
  { name: '영감 가져오기', letter: '+', words: 'idea 자료', ideas: true },
]

const postMenu = (post) => `<div class="holder"><button type="button" class="icon-button" data-do="pop" aria-expanded="false" aria-label="더 보기">${icon('more')}</button><div class="pop end" hidden>
    ${post.out ? `<button type="button" data-do="copy" data-id="${post.id}">${icon('link')}<span>주소 복사</span></button>` : ''}
    <button type="button" data-do="trash" data-id="${post.id}">${icon('trash')}<span>휴지통으로</span></button></div></div>`

const shelfPick = (post, className = 'soft') => `<div class="holder"><button type="button" class="${className}" data-do="pop" aria-expanded="false">${safe(shelfName(post.shelf))}${icon('down', 14)}</button><div class="pop" hidden>${each([{ id: '', name: '미분류' }, ...allShelves()], (shelf) => `<button type="button" data-do="shelve" data-id="${post.id}" data-shelf="${shelf.id}"${parentOf(shelf.id) ? ' class="deep"' : ''}><span>${safe(shelf.name)}</span>${shelf.id === post.shelf ? icon('check') : ''}</button>`)}</div></div>`

const coverPick = (post) => `<div class="holder cover-holder"><button type="button" class="soft" data-do="pop" aria-expanded="false" aria-label="${post.cover ? '표지 바꾸기' : '표지 추가'}">${icon('photo', 16)}<span>${post.cover ? '표지 바꾸기' : '표지 추가'}</span></button><div class="pop end cover-pop" hidden>${each(Object.entries(covers), ([name, label]) => `<button type="button" data-do="cover" data-cover="${name}" aria-label="${label}" aria-pressed="${post.cover === name}"><img src="${coverOf(name)}" alt=""></button>`)}${post.cover ? '<button type="button" class="no-cover" data-do="cover" data-cover="">표지 없애기</button>' : ''}</div></div>`

function writePage(post) {
  const now = stateOf(post)
  return postFrame({
    className: 'write-page',
    meta: `${shelfPick(post)}<time>${dateOf(post.out ? post.out.at : post.at, true)}</time><span class="state" data-state="${now}">${icon(signs[now].sign, 14)}<span>${signs[now].name}</span></span>`,
    cover: post.cover,
    corner: coverPick(post),
    title: `<h1 class="post-title${longTitle(post.title)}" contenteditable="plaintext-only" data-title role="textbox" aria-label="제목">${safe(post.title)}</h1>`,
    body: `<div class="post-body" contenteditable="true" data-body role="textbox" aria-multiline="true" aria-label="본문">${post.body || '<p><br></p>'}</div>`,
    contentsOf: post.body,
  })
}

function refreshState() {
  const post = here()
  const tools = shell.querySelector('.top-right')
  if (!state.publishing) tools.innerHTML = postTools(post)
  const sign = shell.querySelector('.state')
  const now = stateOf(post)
  if (sign.dataset.state !== now) {
    sign.dataset.state = now
    sign.innerHTML = `${icon(signs[now].sign, 14)}<span>${signs[now].name}</span>`
  }
  shell.querySelector('[data-crumb]').innerHTML = titleOf(post)
  const row = shell.querySelector(`.page-row[data-go="${post.id}"]`)
  if (row) row.innerHTML = `<span class="name">${titleOf(post)}</span>${mark(post)}`
  const { links } = contents(post.body)
  shell.querySelector('.contents nav').innerHTML = links
}

let settling
function changed() {
  const body = shell.querySelector('[data-body]')
  here().body = body.innerHTML.replace(/ class="just-in"| data-land=""/g, '')
  body.toggleAttribute('data-empty', !body.textContent.trim() && body.children.length <= 1 && ['P', undefined].includes(body.firstElementChild?.tagName))
  settle()
}
function settle() {
  state.saving = true
  clearTimeout(settling)
  settling = setTimeout(() => {
    state.saving = false
    if (isMine() && isPost()) refreshState()
  }, 500)
  shell.querySelector('.saved')?.replaceChildren('저장하는 중…')
}

function blockAtCaret() {
  const body = shell.querySelector('[data-body]')
  let node = getSelection().anchorNode
  if (!body?.contains(node) || node === body) return null
  while (node.parentNode !== body) node = node.parentNode
  return node.nodeType === 1 ? node : null
}
function caretIn(element) {
  const range = document.createRange()
  range.selectNodeContents(element)
  range.collapse(true)
  const chosen = getSelection()
  chosen.removeAllRanges()
  chosen.addRange(range)
}
function swap(block, html) {
  const box = document.createElement('template')
  box.innerHTML = html
  const fresh = box.content.firstElementChild
  block.replaceWith(fresh)
  if (fresh.tagName === 'HR') {
    const next = document.createElement('p')
    next.innerHTML = '<br>'
    fresh.after(next)
    caretIn(next)
  } else caretIn(fresh.querySelector('li, p, code') ?? fresh)
  changed()
}

const typedAs = [[/^#{1,2} $/, kinds[0]], [/^### $/, kinds[1]], [/^[-*] $/, kinds[2]], [/^1\. $/, kinds[3]], [/^> $/, kinds[4]]]
function watchTyping() {
  const block = blockAtCaret()
  slash.hidden = true
  if (block?.tagName !== 'P') return
  const text = block.textContent.replace(/\u00a0/g, ' ')
  const kind = typedAs.find(([shape]) => shape.test(text))?.[1]
  if (kind) return swap(block, kind.html)
  const asked = text.match(/^\/(\S*)$/)?.[1]
  if (asked === undefined) return
  const some = kinds.filter((one) => `${one.name} ${one.words}`.toLowerCase().replaceAll(' ', '').includes(asked.toLowerCase()))
  if (!some.length) return
  slash.innerHTML = each(some, (one, at) => `<button type="button" data-do="block" data-kind="${kinds.indexOf(one)}"${at ? '' : ' data-at'}><i>${safe(one.letter)}</i><span>${one.name}</span></button>`)
  slash.hidden = false
  const spot = block.getBoundingClientRect()
  const below = spot.bottom + 6 + slash.offsetHeight < innerHeight
  slash.style.left = `${Math.min(spot.left, innerWidth - slash.offsetWidth - 12)}px`
  slash.style.top = `${below ? spot.bottom + 6 : spot.top - slash.offsetHeight - 6}px`
}

function focusBody() {
  const body = shell.querySelector('[data-body]')
  body.focus()
  caretIn(body.firstElementChild ?? body)
}

const dress = document.createElement('div')
dress.className = 'pop dress'
dress.hidden = true
dress.setAttribute('role', 'toolbar')
dress.setAttribute('aria-label', '글자 꾸미기')
dress.innerHTML = '<button type="button" data-dress="bold" aria-label="굵게"><b>가</b></button><button type="button" data-dress="italic" aria-label="기울임"><i>가</i></button><button type="button" data-dress="strikeThrough" aria-label="취소선"><s>가</s></button><button type="button" data-dress="code" aria-label="코드"><code>&lt;/&gt;</code></button><button type="button" data-dress="link" aria-label="링크"></button>'
dress.querySelector('[data-dress="link"]').innerHTML = icon('link', 16)
document.body.append(dress)
dress.addEventListener('mousedown', (event) => {
  event.preventDefault()
  const kind = event.target.closest('button')?.dataset.dress
  if (!kind) return
  const chosen = getSelection().getRangeAt(0)
  if (kind === 'code') {
    const code = document.createElement('code')
    code.textContent = chosen.toString()
    chosen.deleteContents()
    chosen.insertNode(code)
    changed()
  } else if (kind === 'link') say('링크 주소 넣기: 이 시안에는 없어요')
  else document.execCommand(kind)
  dress.hidden = kind === 'code'
})
function placeDress() {
  const chosen = getSelection()
  const inside = chosen.rangeCount && !chosen.isCollapsed && chosen.toString().trim() && shell.querySelector('[data-body]')?.contains(chosen.getRangeAt(0).commonAncestorContainer)
  dress.hidden = !inside
  if (!inside) return
  const spot = chosen.getRangeAt(0).getBoundingClientRect()
  dress.style.left = `${Math.max(8, Math.min(spot.left + spot.width / 2 - dress.offsetWidth / 2, innerWidth - dress.offsetWidth - 8))}px`
  dress.style.top = `${spot.top > 120 ? spot.top - dress.offsetHeight - 8 : spot.bottom + 8}px`
}
document.addEventListener('selectionchange', placeDress)
addEventListener('scroll', placeDress, { passive: true })

Object.assign(acts, {
  write({ shelf }) {
    const id = Math.max(0, ...state.posts.map((post) => post.id)) + 1
    const inside = shelf || (allShelves().some((one) => one.id === state.at) ? state.at : '')
    state.posts.push({ id, title: '', shelf: inside, body: '', cover: '', at: Date.now(), out: null })
    if (inside) [inside, parentOf(inside)?.id].filter(Boolean).forEach((one) => state.open.add(one))
    go(String(id), 'mine')
    shell.querySelector('[data-title]').focus()
  },
  shelve({ id, shelf }) {
    postOf(id).shelf = shelf
    draw()
  },
  cover({ cover }) {
    here().cover = cover
    const top = scrollY
    draw()
    scrollTo(0, top)
  },
  trash({ id }) {
    undoable(() => {
      state.trash.unshift({ post: postOf(id), left: 30 })
      state.posts = state.posts.filter((post) => post.id !== Number(id))
      state.front = state.front.filter((one) => one !== Number(id))
    }, '휴지통으로 옮겼어요. 30일 동안 되돌릴 수 있어요')
    state.at = 'home'
    draw()
  },
  block({ kind }) {
    const chosen = kinds[kind]
    const block = blockAtCaret()
    slash.hidden = true
    if (chosen.ideas) {
      block.innerHTML = '<br>'
      caretIn(block)
      changed()
      keepSpot()
      return showIdeas(true)
    }
    swap(block, chosen.html)
  },
})

slash.addEventListener('mousedown', (event) => event.preventDefault())
document.addEventListener('input', (event) => {
  if (event.target.matches('[data-title]')) {
    here().title = event.target.textContent.replace(/\s+/g, ' ')
    if (!event.target.textContent) event.target.replaceChildren()
    event.target.classList.toggle('long', !!longTitle(here().title))
    settle()
  }
  if (event.target.matches('[data-body]')) {
    changed()
    if (!event.isComposing) watchTyping()
  }
})
document.addEventListener('compositionend', (event) => event.target.matches('[data-body]') && setTimeout(watchTyping))
document.addEventListener('keydown', (event) => {
  if (event.isComposing) return
  if (event.target.matches('[data-title]') && ['Enter', 'ArrowDown'].includes(event.key)) {
    event.preventDefault()
    focusBody()
  }
  if (slash.hidden || !event.target.matches('[data-body]')) return
  const rows = [...slash.children]
  const at = rows.findIndex((row) => row.hasAttribute('data-at'))
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    rows[at].removeAttribute('data-at')
    const next = rows[(at + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]
    next.setAttribute('data-at', '')
    next.scrollIntoView({ block: 'nearest' })
  } else if (event.key === 'Enter') {
    event.preventDefault()
    event.stopImmediatePropagation()
    acts.block(rows[at].dataset)
  } else if (event.key === 'Escape') slash.hidden = true
})
document.addEventListener('mousedown', (event) => {
  if (!slash.contains(event.target)) slash.hidden = true
})
document.addEventListener('paste', (event) => {
  if (!event.target.closest?.('[data-body]')) return
  event.preventDefault()
  document.execCommand('insertText', false, event.clipboardData.getData('text/plain'))
})
document.execCommand('defaultParagraphSeparator', false, 'p')
