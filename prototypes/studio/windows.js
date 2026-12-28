const pane = document.getElementById('window')
const FOUND_AT_ONCE = 20
const RECENT = 6
const AROUND = 24
let finished = ''

const pathName = (topic) => (topic ? [...new Set([parentOf(topic), topicOf(topic)])].map(({ name }) => name).join(' › ') : '미분류')
const topicOptions = (chosen) => `<option value=""${chosen ? '' : ' selected'}>미분류</option>${each(
  topics.flatMap((topic) => [topic, ...topic.children]),
  ({ id }) => `<option value="${id}"${id === chosen ? ' selected' : ''}>${safe(pathName(id))}</option>`,
)}`

const closeButton = () => `<button type="button" class="round" data-close aria-label="닫기">${icon('close')}</button>`

const written = () => ({
  title: stage.querySelector('.title').value.trim(),
  text: stage.querySelector('.post-body').innerText.trim(),
  filled: !!stage.querySelector('.post-body').innerText.trim() || !!stage.querySelector('.post-body img'),
})

const publicAddress = (post) => `https://blog.example.com/posts/${640 - post.place}`

function lacking(post, { title, filled }) {
  const saving = form.elements.save.value
  if (saving === 'failed') return '마지막에 쓴 내용을 저장하지 못했어요. 저장한 뒤에 발행할 수 있어요.'
  if (saving === 'saving') return '저장이 끝나면 발행할 수 있어요.'
  const needs = [!title && '제목', !filled && '본문', !post.topic && '카테고리'].filter(Boolean)
  return needs.length ? `발행하려면 ${needs.join(', ')}${needs.at(-1) === '카테고리' ? '가' : '이'} 있어야 해요.` : ''
}

const addressRow = (post) => `<div class="address"><span class="name">${publicAddress(post)}</span><button type="button" class="button" data-copy="${publicAddress(post)}">복사</button></div>`

function publishWindow(post) {
  const now = written()
  if (finished) {
    return `<div class="window-head"><h2 id="window-title" tabindex="-1">${finished === 'private' ? '비공개로 바꿨어요' : '발행했어요'}</h2>${closeButton()}</div>
      ${finished === 'private' ? '<p class="soft">이제 독자가 이 글을 볼 수 없어요. 다시 발행하면 같은 주소로 돌아와요.</p>' : `${addressRow(post)}`}
      <div class="window-foot">${finished === 'private' ? '' : `<button type="button" class="button" data-later="블로그에서 보기">${icon('out')}블로그에서 보기</button>`}<button type="button" class="button strong" data-close>닫기</button></div>`
  }
  const problem = lacking(post, now)
  const published = post.access !== 'private'
  const settled = post.access === 'public'
  const heading = { private: '발행', public: '발행 관리', changed: '다시 발행' }[post.access]
  return `<div class="window-head"><h2 id="window-title" tabindex="-1">${heading}</h2>${closeButton()}</div>
    <div class="sample">${post.cover ? `<img src="${coverOf(post.cover)}" alt="">` : ''}<div><b>${now.title ? safe(now.title) : '<span class="untitled">제목 없음</span>'}</b>${now.text ? `<p>${safe(now.text.slice(0, 200))}</p>` : ''}</div></div>
    <div class="field"><label for="publish-topic">카테고리</label>
      <div class="pick"><select id="publish-topic" data-pick>${topicOptions(post.topic)}</select>${icon('down')}</div>
      <form class="new-topic" data-new-topic hidden><input name="name" required maxlength="40" aria-label="새 카테고리 이름" placeholder="새 카테고리 이름"><button class="button">만들기</button></form>
      <button type="button" class="text" data-open-topic>${icon('plus')}새 카테고리</button></div>
    ${published ? `<div class="field"><span class="label">글 주소</span>${addressRow(post)}</div>` : ''}
    <p class="${problem ? 'problem' : 'soft'}"${problem ? ' role="alert"' : ''}>${
      problem || (settled ? '독자가 보는 글과 지금 글이 같아요.' : post.access === 'changed' ? '다시 발행하기 전까지 독자는 이전 글을 봐요.' : `독자에게 이 글과 ‘${safe(pathName(post.topic))}’ 이름이 보여요. 같은 카테고리의 다른 글은 공개되지 않아요.`)
    }</p>
    <div class="window-foot">${published ? `<button type="button" class="button quiet-danger" data-unpublish>비공개로 바꾸기</button>` : ''}${settled ? '<button type="button" class="button strong" data-close>닫기</button>' : `<button type="button" class="button primary" data-publish${problem ? ' disabled' : ''}>${heading}</button>`}</div>`
}

function previewWindow(post) {
  const phone = pane.dataset.width === 'phone'
  const body = form.elements.body.value
  const seen = new URLSearchParams({
    ...frame(),
    nav: 'open',
    amount: form.elements.amount.value,
    body: body === 'auto' ? TAIL[post.place % TAIL.length] : body,
    lead: post.title.trim() ? form.elements.lead.value : 'blank',
    cover: post.cover ? 'auto' : 'no',
    post: post.place,
    bare: 1,
  })
  if (!post.topic) seen.set('loose', 1)
  const width = (value, name, sign) => `<button type="button" data-width="${value}" aria-label="${name} 너비" aria-pressed="${phone === (value === 'phone')}">${icon(sign)}</button>`
  return `<div class="window-head"><h2 id="window-title" tabindex="-1">미리보기</h2><div class="layouts" role="group" aria-label="미리보기 너비">${width('wide', '컴퓨터', 'screen')}${width('phone', '휴대폰', 'phone')}</div>
      ${publishButton(post)}${closeButton()}</div>
    <div class="glass"><iframe title="독자가 볼 글" src="../blog-post/index.html?${seen}"></iframe></div>`
}

const lighten = (text, words) => {
  const marks = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!marks.length) return safe(text)
  return each(text.split(new RegExp(`(${marks.join('|')})`, 'gi')), (part, index) => (index % 2 ? `<mark>${safe(part)}</mark>` : safe(part)))
}

function around(text, words) {
  const low = text.toLowerCase()
  const at = Math.min(...words.map((word) => low.indexOf(word)).filter((found) => found >= 0))
  if (!Number.isFinite(at) || at <= AROUND) return text
  return `…${text.slice(at - AROUND)}`
}

function searchResults(typed) {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
  const posts = myPosts()
  if (!words.length) return { words, all: posts.slice(0, RECENT), name: '최근 글' }
  const all = posts.filter((post) => {
    const whole = `${post.title} ${post.text} ${pathName(post.topic)}`.toLowerCase()
    return words.every((word) => whole.includes(word))
  })
  return { words, all, name: `${all.length}편` }
}

function drawResults(typed) {
  const list = pane.querySelector('[role="listbox"]')
  const { words, all, name } = searchResults(typed)
  pane.querySelector('.found').textContent = all.length > FOUND_AT_ONCE ? `${name} 중 처음 ${FOUND_AT_ONCE}편 · 더 적으면 좁혀져요` : all.length ? name : ''
  list.innerHTML = all.length
    ? each(all.slice(0, FOUND_AT_ONCE), (post, index) => `<a role="option" id="found-${index}" aria-selected="${index === 0}" tabindex="-1" href="${address({ post: post.place })}"><b>${post.title.trim() ? lighten(post.title, words) : titleOf(post)}</b><span class="excerpt">${lighten(around(post.text, words), words)}</span><span class="about">${post.access === 'public' ? '' : accessOf(post)}<span class="name">${lighten(pathName(post.topic), words)}</span>${dateOf(post)}</span></a>`)
    : `<p class="soft">‘${safe(typed.trim())}’에 맞는 글이 없어요.</p>`
  pane.querySelector('input').setAttribute('aria-activedescendant', all.length ? 'found-0' : '')
  list.scrollTop = 0
}

const searchWindow = () => `<h2 class="unseen" id="window-title">내 글 검색</h2>
  <div class="search-line">${icon('search')}<input type="text" role="combobox" aria-expanded="true" aria-controls="found" aria-autocomplete="list" aria-label="내 글 검색" placeholder="제목, 본문, 카테고리에서 찾기" autocomplete="off" enterkeyhint="go">${closeButton()}</div>
  <p class="found" role="status"></p><div class="found-list" role="listbox" id="found" aria-label="찾은 글"></div>`

const windows = { publish: publishWindow, preview: previewWindow, search: searchWindow }

const asker = document.createElement('dialog')
asker.className = 'window ask'
asker.setAttribute('role', 'alertdialog')
asker.setAttribute('aria-labelledby', 'ask-title')
document.body.append(asker)

function ask({ title, lines, yes = '', danger = false, done }) {
  asker.innerHTML = `<h2 id="ask-title">${safe(title)}</h2>${each(lines, (line) => `<p class="soft">${safe(line)}</p>`)}
    <div class="window-foot"><button type="button" class="button strong" data-no>${yes ? '취소' : '알겠어요'}</button>${yes ? `<button type="button" class="button ${danger ? 'danger' : 'primary'}" data-yes>${yes}</button>` : ''}</div>`
  asker.done = done
  asker.showModal()
  asker.querySelector('[data-no]').focus()
}
asker.addEventListener('click', (event) => {
  const target = event.target.closest('button')
  if (!target && event.target !== asker) return
  asker.close()
  if (target && 'yes' in target.dataset) asker.done()
})

function drawWindow() {
  const kind = pane.dataset.kind
  const saying = toast.parentElement === pane
  pane.className = `window ${kind}`
  pane.innerHTML = windows[kind](current)
  if (saying) pane.append(toast)
  if (kind === 'search') drawResults('')
}

function openWindow(kind) {
  if (['publish', 'preview'].includes(kind) && !writing) return
  if (root.hasAttribute('data-drawer')) toggleMenu()
  closePops()
  finished = ''
  if (kind === 'categories') openCategories()
  pane.dataset.kind = kind
  pane.dataset.width = 'wide'
  drawWindow()
  if (!pane.open) pane.showModal()
  pane.querySelector(kind === 'search' || (kind === 'categories' && !topics.length) ? 'input' : 'h2').focus()
}

function move(step) {
  const choices = [...pane.querySelectorAll('[role="option"]')]
  if (!choices.length) return
  const at = choices.findIndex((choice) => choice.ariaSelected === 'true')
  const next = Math.max(0, Math.min(choices.length - 1, at + step))
  choices[at].ariaSelected = 'false'
  choices[next].ariaSelected = 'true'
  choices[next].scrollIntoView({ block: 'nearest' })
  pane.querySelector('input').setAttribute('aria-activedescendant', choices[next].id)
}

function setAccess(value, done) {
  form.elements.access.value = value
  finished = done
  show()
  drawWindow()
  pane.querySelector('h2').focus()
}

pane.addEventListener('click', (event) => {
  if (event.target === pane) return pane.close()
  const target = event.target.closest('button')
  if (!target) return
  const { dataset } = target
  if ('close' in dataset) pane.close()
  if ('publish' in dataset) setAccess('public', 'public')
  if ('unpublish' in dataset) setAccess('private', 'private')
  if ('openTopic' in dataset) {
    target.hidden = true
    pane.querySelector('[data-new-topic]').hidden = false
    pane.querySelector('[data-new-topic] input').focus()
  }
  if (dataset.width) {
    pane.dataset.width = dataset.width
    for (const button of pane.querySelectorAll('[data-width]')) button.ariaPressed = String(button === target)
  }
  if (dataset.copy) {
    navigator.clipboard.writeText(dataset.copy).then(
      () => (target.textContent = '복사했어요'),
      () => (target.textContent = '복사 못 함'),
    )
  }
})
pane.addEventListener('change', (event) => {
  if (!event.target.matches('[data-pick]')) return
  pickTopic(event.target.value)
  drawWindow()
  pane.querySelector('[data-pick]').focus()
})
pane.addEventListener('submit', (event) => {
  event.preventDefault()
  const id = `new-${topics.length}`
  topics.push({ id, name: event.target.elements.name.value.trim(), children: [] })
  pickTopic(id)
  drawWindow()
  pane.querySelector('[data-pick]').focus()
})
pane.addEventListener('input', (event) => {
  if (event.target.matches('[role="combobox"]')) drawResults(event.target.value)
})
pane.addEventListener('keydown', (event) => {
  if (!event.target.matches('[role="combobox"]') || event.isComposing) return
  if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault()
    move(event.key === 'ArrowDown' ? 1 : -1)
  }
  if (event.key === 'Enter') pane.querySelector('[role="option"][aria-selected="true"]')?.click()
})
pane.addEventListener('close', () => {
  if (pane.open) return
  document.body.append(toast)
  pane.replaceChildren()
})
addEventListener('keydown', (event) => {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return
  event.preventDefault()
  if (!pane.open) openWindow('search')
})
