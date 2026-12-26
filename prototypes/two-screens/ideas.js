const ADDRESS = /^https?:\/\/\S+$/
let spot = null

const tagsIn = (text) => [...text.matchAll(/(^|\s)#([\p{L}\d_]+)/gu)].map((found) => found[2])
const bare = (text) => text.replace(/(^|\s)#[\p{L}\d_]+/gu, '').trim()
const usedIn = (idea) => idea.used.map(postOf).filter(Boolean)

function ideaFrom(text) {
  const lines = bare(text).split('\n')
  const at = lines.findIndex((line) => ADDRESS.test(line.trim()))
  const url = at < 0 ? '' : lines.splice(at, 1)[0].trim()
  const site = url ? new URL(url).hostname : ''
  return { id: Math.max(0, ...state.ideas.map((idea) => idea.id)) + 1, text: lines.join('\n').trim(), url, site, name: url ? site : '', about: url ? '실제 앱에서는 제목과 그림을 가져와 채웁니다.' : '', tags: tagsIn(text), at: Date.now(), used: [] }
}
function gather(text) {
  if (!text.trim()) return null
  const idea = ideaFrom(text)
  state.ideas.unshift(idea)
  return idea
}

const ideaInside = (idea) => `${idea.picture ? `<img src="${idea.picture}" alt="">` : ''}${idea.url ? `<span class="idea-link"><b>${safe(idea.name)}</b><small>${safe(idea.about)}</small><em>${icon('link', 13)}${safe(idea.site)}</em></span>` : ''}${idea.text ? `<p data-do="idea-edit" data-id="${idea.id}">${safe(idea.text)}</p>` : ''}`

function ideaCard(idea) {
  const used = usedIn(idea)
  const editing = state.editing === idea.id
  return `<li class="idea" data-idea="${idea.id}">${ideaInside(editing ? { ...idea, text: '' } : idea)}
    ${editing || (idea.url && !idea.text) ? `<textarea rows="1" class="idea-think" data-think="${idea.id}" placeholder="내 생각 한 줄" aria-label="내 생각 한 줄">${safe(idea.text)}</textarea>` : ''}
    ${used.length ? `<p class="idea-used">${each(used, (post) => `<button type="button" data-go="${post.id}">${icon('posts', 13)}${titleOf(post)}</button>`)}</p>` : ''}
    <footer>${each(idea.tags, (tag) => `<button type="button" data-do="tag" data-tag="${tag}">#${safe(tag)}</button>`)}<i></i><button type="button" class="idea-write" data-do="idea-write" data-id="${idea.id}">${icon('pen', 14)}글로 쓰기</button><button type="button" class="idea-drop" data-do="idea-drop" data-id="${idea.id}" aria-label="지우기">${icon('trash', 15)}</button></footer></li>`
}

function ideasPage() {
  const tags = [...new Set(state.ideas.flatMap((idea) => idea.tags))]
  const some = state.ideas.filter((idea) => !state.tag || idea.tags.includes(state.tag))
  return `<div class="list-head"><div class="list-title"><h1 class="name">영감</h1><span class="count">${state.ideas.length}</span></div><span class="only-me">${icon('lock', 14)}나만 보기</span></div>
    <label class="gather"><textarea rows="1" data-gather placeholder="링크, 문장, 떠오른 생각을 붙여 넣으세요" aria-label="영감 모으기"></textarea><button type="button" class="soft" data-do="gather">모으기</button></label>
    ${tags.length ? `<nav class="kinds" aria-label="태그로 고르기"><button type="button" data-do="tag" data-tag="" aria-pressed="${!state.tag}">모두</button>${each(tags, (tag) => `<button type="button" data-do="tag" data-tag="${tag}" aria-pressed="${state.tag === tag}">#${safe(tag)}</button>`)}</nav>` : ''}
    ${some.length ? `<ul class="ideas">${each(some, ideaCard)}</ul>` : '<p class="empty">나중에 글에 쓸 만한 것을 여기에 모아 두세요. 제목은 필요 없습니다.</p>'}`
}

function ideasPanel() {
  const post = here()
  const fits = (idea) => idea.tags.includes(shelfName(post.shelf))
  const list = [...state.ideas].sort((a, b) => fits(b) - fits(a))
  return `<aside class="ideas-panel" aria-label="영감"><header><h2>영감</h2><button type="button" class="icon-button" data-do="ideas" aria-label="영감 닫기">${icon('close')}</button></header>
    ${list.length ? `<ul>${each(list, (idea) => `<li class="idea" draggable="true" data-idea="${idea.id}">${ideaInside(idea)}<footer>${idea.used.includes(post.id) ? `<span class="put-in">${icon('check', 14)}이 글에 씀</span>` : each(idea.tags, (tag) => `<span>#${safe(tag)}</span>`)}<i></i><button type="button" class="idea-write" data-do="idea-put" data-id="${idea.id}">${icon('plus', 14)}넣기</button></footer></li>`)}</ul>` : `<p class="empty">모아 둔 것이 없어요.<br>${KEY.jot}를 누르면 어디서든 모을 수 있습니다.</p>`}</aside>`
}

const asBlocks = (idea) => `${each(idea.text.split(/\n+/).filter(Boolean), (line) => `<p>${safe(line)}</p>`)}${idea.url ? `<blockquote><p>${safe(idea.name)}<br><a href="${safe(idea.url)}">${safe(idea.site)}</a></p></blockquote>` : ''}${idea.picture && !idea.url ? `<figure><img src="${idea.picture}" alt=""></figure>` : ''}`

function keepSpot() {
  spot = blockAtCaret()
}
function putIdea(id, before = null) {
  const idea = state.ideas.find((one) => one.id === Number(id))
  const body = shell.querySelector('[data-body]')
  const box = document.createElement('template')
  box.innerHTML = asBlocks(idea)
  const fresh = [...box.content.children]
  const place = before ?? (spot?.isConnected ? spot : body.lastElementChild)
  if (place) place.after(...fresh)
  else body.append(...fresh)
  if (place && !place.textContent.trim() && place.tagName === 'P') place.remove()
  spot = fresh.at(-1)
  if (!idea.used.includes(state.at)) idea.used.push(state.at)
  changed()
  shell.querySelector('.ideas-panel').outerHTML = ideasPanel()
  fresh.forEach((block) => block.classList.add('just-in'))
  setTimeout(() => {
    fresh.forEach((block) => {
      block.classList.remove('just-in')
      if (!block.className) block.removeAttribute('class')
    })
    if (isPost() && isMine()) changed()
  }, 1200)
  fresh[0]?.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' })
}
function showIdeas(open) {
  const top = scrollY
  state.ideasOpen = open
  const at = [...(shell.querySelector('[data-body]')?.children ?? [])].indexOf(spot)
  draw()
  scrollTo(0, top)
  spot = at < 0 ? null : shell.querySelector('[data-body]').children[at]
}

function openJot() {
  jot.innerHTML = `<header>${icon('idea', 16)}<b>영감 모으기</b><button type="button" class="icon-button" data-do="jot-close" aria-label="닫기">${icon('close')}</button></header><textarea rows="3" placeholder="링크나 떠오른 생각. #태그도 됩니다" aria-label="영감"></textarea><footer><kbd>${KEY.keep}</kbd><button type="button" class="button main-button" data-do="jot-keep">모으기</button></footer>`
  jot.hidden = false
  jot.querySelector('textarea').focus()
}

Object.assign(acts, {
  jot: openJot,
  'jot-close': () => (jot.hidden = true),
  'jot-keep'() {
    const idea = gather(jot.querySelector('textarea').value)
    jot.hidden = true
    if (!idea) return
    say('영감에 모아 뒀어요')
    if (isMine() && state.at === IDEAS) draw()
    else if (shell.querySelector('.ideas-panel')) shell.querySelector('.ideas-panel').outerHTML = ideasPanel()
  },
  gather() {
    if (!gather(shell.querySelector('[data-gather]').value)) return
    state.tag = ''
    draw()
    shell.querySelector('.idea').classList.add('came')
    shell.querySelector('[data-gather]').focus()
  },
  tag({ tag }) {
    state.tag = tag
    draw()
  },
  'idea-edit'({ id }) {
    if (state.at !== IDEAS || getSelection().toString()) return
    state.editing = Number(id)
    draw()
    const field = shell.querySelector(`[data-think="${id}"]`)
    field.focus()
    field.setSelectionRange(field.value.length, field.value.length)
  },
  ideas() {
    keepSpot()
    showIdeas(!state.ideasOpen)
  },
  'idea-put': ({ id }) => putIdea(id),
  'idea-write'({ id }) {
    const idea = state.ideas.find((one) => one.id === Number(id))
    acts.write({ shelf: '' })
    here().body = asBlocks(idea)
    idea.used.push(state.at)
    draw()
    shell.querySelector('[data-title]').focus()
  },
  'idea-drop'({ id }) {
    undoable(() => {
      state.trash.unshift({ idea: state.ideas.find((idea) => idea.id === Number(id)), left: 30 })
      state.ideas = state.ideas.filter((idea) => idea.id !== Number(id))
    }, '영감을 휴지통으로 옮겼어요')
    draw()
  },
})

document.addEventListener('keydown', (event) => {
  if (event.target.dataset?.think && !event.isComposing && (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey))) {
    event.preventDefault()
    return event.target.blur()
  }
  if (!event.target.matches('[data-gather]') || event.isComposing || event.key !== 'Enter' || event.shiftKey) return
  event.preventDefault()
  acts.gather()
})
document.addEventListener('change', (event) => {
  if (!event.target.dataset.think) return
  const idea = state.ideas.find((one) => one.id === Number(event.target.dataset.think))
  if (event.target.value.trim() || idea.url || idea.picture) idea.text = event.target.value.trim()
})
document.addEventListener('focusout', (event) => {
  if (event.target.matches?.('[data-body]')) keepSpot()
  const id = Number(event.target.dataset?.think)
  if (id) setTimeout(() => {
    if (document.activeElement?.dataset.think === String(id)) return
    if (state.editing === id) state.editing = 0
    const card = shell.querySelector(`.ideas [data-idea="${id}"]`)
    if (card) card.outerHTML = ideaCard(state.ideas.find((idea) => idea.id === id))
    shell.querySelectorAll('.ideas textarea').forEach(fit)
  }, 150)
})

let carried = ''
document.addEventListener('dragstart', (event) => {
  carried = event.target.closest?.('.ideas-panel [data-idea]')?.dataset.idea ?? ''
  if (carried) event.dataTransfer.setData('text/plain', '영감')
})
document.addEventListener('dragover', (event) => {
  if (!carried || !event.target.closest?.('.write-page')) return
  event.preventDefault()
  shell.querySelectorAll('[data-land]').forEach((block) => block.removeAttribute('data-land'))
  landing(event.clientY)?.setAttribute('data-land', '')
})
document.addEventListener('drop', (event) => {
  if (!carried || !event.target.closest?.('.write-page')) return
  event.preventDefault()
  const block = landing(event.clientY)
  shell.querySelectorAll('[data-land]').forEach((one) => one.removeAttribute('data-land'))
  putIdea(carried, block)
})
document.addEventListener('dragend', () => {
  carried = ''
  shell.querySelectorAll('[data-land]').forEach((block) => block.removeAttribute('data-land'))
})
const landing = (y) => [...shell.querySelector('[data-body]').children].filter((block) => block.getBoundingClientRect().top < y).at(-1) ?? shell.querySelector('[data-body]').firstElementChild
