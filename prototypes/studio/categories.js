const DRAG_FROM = 4
const DEPTH = 22
const EDGE = 44
const shelves = new Map()
let sample = ''

const copy = (tree) => structuredClone(tree)
const flat = (tree) => tree.flatMap((topic) => [topic, ...topic.children])
const siblingsIn = (tree, parent) => (parent ? tree.find((topic) => topic.id === parent).children : tree)
const homeOf = (tree, id) => tree.find((topic) => topic.children.some((child) => child.id === id))?.id ?? ''
const findIn = (tree, id) => flat(tree).find((topic) => topic.id === id)
const cleaned = (name) => name.trim().replace(/\s+/g, ' ')
const quoted = (name) => `‘${name}’`
const batchim = (name) => { const last = name.at(-1)?.charCodeAt(0) ?? 0; return last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 > 0 }
const object = (name) => `${quoted(name)}${batchim(name) ? '을' : '를'}`
const fresh = (name = '') => ({ id: `new-${crypto.randomUUID().slice(0, 8)}`, name, children: [] })

const SHELVES = {
  plain: () => copy(topics),
  one: () => copy(topics.slice(0, 1)),
  none: () => [],
  many: () =>
    Array.from({ length: 48 }, (_, at) => ({
      id: `m${at}`,
      name: ['개발', '회고', '사이드 프로젝트 (진행 중인 것과 끝난 것 모두)', '독서', 'AI/ML', 'English'][at % 6] + (at < 6 ? '' : ` ${Math.floor(at / 6) + 1}`),
      children: Array.from({ length: at % 4 === 0 ? 6 : 0 }, (_, inside) => ({ id: `m${at}-${inside}`, name: `하위 ${inside + 1}`, children: [] })),
    })),
}

function shelve(posts, kind, amount) {
  sample = `${amount === 'messy'} ${kind}`
  if (!shelves.has(sample)) shelves.set(sample, SHELVES[kind]().map((topic) => ({ ...topic, children: topic.children.map((child) => ({ children: [], ...child })) })))
  topics = shelves.get(sample)
  const known = new Set(flat(topics).map(({ id }) => id))
  const spread = kind === 'many' ? [...known] : []
  return posts.map((post) => ({ ...post, topic: spread.length && post.topic ? spread[(post.place * 7) % spread.length] : known.has(post.topic) ? post.topic : '' }))
}

function keep(tree) {
  topics = tree
  shelves.set(sample, tree)
}

function put(tree, id, { parent, before }) {
  const next = copy(tree)
  const moving = findIn(next, id)
  const from = siblingsIn(next, homeOf(next, id))
  from.splice(from.indexOf(moving), 1)
  const to = siblingsIn(next, parent)
  const at = before ? to.findIndex((topic) => topic.id === before) : to.length
  to.splice(at, 0, moving)
  return next
}

function refusal(tree, id, parent) {
  const moving = findIn(tree, id)
  if (parent && moving.children.length > 0) return '하위 카테고리가 있으면 다른 카테고리 안에 넣을 수 없어요'
  const twin = siblingsIn(tree, parent).some((topic) => topic.id !== id && cleaned(topic.name) === cleaned(moving.name))
  if (!twin) return ''
  return parent ? `${quoted(findIn(tree, parent).name)}에 같은 이름이 있어요` : '맨 위 단계에 같은 이름이 있어요'
}

function countsOf(id, posts, tree = topics) {
  const ids = new Set([id, ...(findIn(tree, id)?.children ?? []).map((child) => child.id)])
  const own = posts.filter((post) => post.topic === id)
  const all = posts.filter((post) => ids.has(post.topic))
  const open = (list) => list.filter((post) => post.access !== 'private').length
  return { all: all.length, open: open(all), own: own.length, ownOpen: open(own) }
}

function undeletable(tree, id, posts) {
  if (findIn(tree, id).children.length > 0) return '하위 카테고리를 먼저 옮기거나 지워야 지울 수 있어요.'
  const { ownOpen } = countsOf(id, posts)
  return ownOpen ? `공개한 글 ${ownOpen}편을 다른 카테고리로 옮기거나 비공개로 바꿔야 지울 수 있어요.` : ''
}

function aim({ x, y, startX, rows, tree, id }) {
  const depth = homeOf(tree, id) ? 1 : 0
  const others = rows.filter(({ dataset }) => dataset.row !== id && homeOf(tree, dataset.row) !== id)
  if (!others.length) return null
  const row = others.find((each) => y < each.getBoundingClientRect().bottom) ?? others.at(-1)
  const box = row.getBoundingClientRect()
  const share = (y - box.top) / box.height
  const over = row.dataset.row
  const parent = homeOf(tree, over)
  const shown = (owner) => others.filter((each) => homeOf(tree, each.dataset.row) === owner)
  const after = (list, one) => list.filter((topic) => topic.id !== id)[list.filter((topic) => topic.id !== id).findIndex((topic) => topic.id === one) + 1]?.id ?? ''
  const line = (target, level) => ({ y: target, level })
  const full = findIn(tree, id).children.length > 0
  if (!parent) {
    const inside = shown(over)
    if (share < 0.3) return { parent: '', before: over, line: line(box.top, 0) }
    if (share < 0.7 && !full) return { parent: over, before: '', into: row }
    if (inside.length && !full) return { parent: over, before: inside[0].dataset.row, line: line(box.bottom, 1) }
    const last = inside.at(-1) ?? row
    return { parent: '', before: after(tree, over), line: line(last.getBoundingClientRect().bottom, 0) }
  }
  const family = shown(parent)
  const last = family.at(-1)
  const leaving = last === row && share > 0.5 && depth + (x - startX) / DEPTH < 0.5
  if (full || leaving) return { parent: '', before: after(tree, parent), line: line(last.getBoundingClientRect().bottom, 0) }
  if (share < 0.5) return { parent, before: over, line: line(box.top, 1) }
  return { parent, before: after(siblingsIn(tree, parent), over), line: line(box.bottom, 1) }
}

function destination(tree, { parent, before, into }) {
  const name = parent && findIn(tree, parent).name
  if (into) return `${quoted(name)} 안으로`
  if (before) return `${quoted(findIn(tree, before).name)} 위로`
  return name ? `${quoted(name)}의 맨 아래로` : '맨 아래로'
}

const ghost = document.createElement('div')
ghost.className = 'ghost'
const rule = document.createElement('div')
rule.className = 'rule'

function drag(event, { id, list, scroller, tree, unfold, done }) {
  const start = { x: event.clientX, y: event.clientY }
  const point = { ...start }
  const host = list().closest('dialog') ?? document.body
  const own = () => list().querySelector(`[data-row="${id}"]`)
  let on = false
  let goal = null
  let refused = ''
  let waiting = ''
  let timer = 0
  let frameId = 0

  function begin() {
    on = true
    root.dataset.dragging = ''
    own().dataset.lifted = ''
    ghost.innerHTML = '<b></b><span></span>'
    ghost.firstChild.textContent = findIn(tree(), id).name || '이름 없음'
    host.append(ghost, rule)
    getSelection().removeAllRanges()
    step()
  }

  function step() {
    const box = scroller().getBoundingClientRect()
    const near = point.y < box.top + EDGE ? point.y - box.top - EDGE : point.y > box.bottom - EDGE ? point.y - box.bottom + EDGE : 0
    if (near) scroller().scrollTop += Math.max(-14, Math.min(14, near / 3))
    const rows = [...list().querySelectorAll('[data-row]')].filter((each) => each.offsetParent)
    const outside = point.x < box.left - 60 || point.x > box.right + 60 || point.y > box.bottom + 60 || point.y < box.top - 60
    const kept = own().getBoundingClientRect()
    const home = point.y >= kept.top && point.y <= kept.bottom && Math.abs(point.x - start.x) < DEPTH / 2
    goal = outside || home ? null : aim({ x: point.x, y: point.y, startX: start.x, rows, tree: tree(), id })
    refused = goal ? refusal(tree(), id, goal.parent) : ''
    for (const each of rows) each.classList.toggle('into', each === goal?.into && !refused)
    rule.hidden = !goal?.line || !!refused
    if (goal?.line) {
      const area = list().getBoundingClientRect()
      const shift = goal.line.level * DEPTH + 8
      Object.assign(rule.style, { top: `${goal.line.y}px`, left: `${area.left + shift}px`, width: `${area.width - shift - 8}px` })
      if (goal.line.y < box.top || goal.line.y > box.bottom) rule.hidden = true
    }
    ghost.classList.toggle('no', !!refused)
    ghost.lastChild.textContent = refused || (goal ? destination(tree(), goal) : '놓으면 그대로 둬요')
    ghost.style.translate = `${Math.min(point.x + 14, innerWidth - ghost.offsetWidth - 8)}px ${Math.min(point.y + 12, innerHeight - ghost.offsetHeight - 8)}px`
    const hover = goal?.into && !refused ? goal.parent : ''
    if (hover !== waiting) {
      clearTimeout(timer)
      waiting = hover
      if (hover) timer = setTimeout(() => unfold(hover), 600)
    }
    frameId = requestAnimationFrame(step)
  }

  function finish(drop) {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', up)
    removeEventListener('pointercancel', cancel)
    removeEventListener('keydown', escape, true)
    if (!on) return
    cancelAnimationFrame(frameId)
    clearTimeout(timer)
    ghost.remove()
    rule.remove()
    delete root.dataset.dragging
    for (const each of list().querySelectorAll('.into')) each.classList.remove('into')
    for (const each of list().querySelectorAll('[data-lifted]')) delete each.dataset.lifted
    addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => removeEventListener('click', swallow, true))
    if (drop && goal && !refused) done(goal)
  }

  function swallow(click) {
    click.preventDefault()
    click.stopPropagation()
  }
  function move(moved) {
    Object.assign(point, { x: moved.clientX, y: moved.clientY })
    if (!on && Math.hypot(point.x - start.x, point.y - start.y) > DRAG_FROM) begin()
  }
  const up = () => finish(true)
  const cancel = () => finish(false)
  function escape(pressed) {
    if (pressed.key !== 'Escape' || !on) return
    pressed.preventDefault()
    pressed.stopPropagation()
    finish(false)
  }
  addEventListener('pointermove', move)
  addEventListener('pointerup', up)
  addEventListener('pointercancel', cancel)
  addEventListener('keydown', escape, true)
}

const same = (one, other) => JSON.stringify(flat(one).map((topic) => [topic.id, homeOf(one, topic.id)])) === JSON.stringify(flat(other).map((topic) => [topic.id, homeOf(other, topic.id)]))

function undoable(words, back) {
  say(words)
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = '되돌리기'
  button.addEventListener('click', () => {
    toast.classList.remove('on')
    back()
  })
  toast.append(button)
  clearTimeout(toast.timer)
  toast.timer = setTimeout(() => toast.classList.remove('on'), 6000)
}

function commit(tree, words) {
  const before = topics
  keep(tree)
  show()
  undoable(words, () => {
    keep(before)
    show()
    redrawIfOpen()
  })
}

const renamedWords = (id) => (countsOf(id, myPosts()).open ? '이름을 바꿨어요. 블로그에도 바뀌어요.' : '이름을 바꿨어요.')

function askDelete(id) {
  const { name } = findIn(topics, id)
  const blocked = undeletable(topics, id, myPosts())
  if (blocked) return ask({ title: `${quoted(name)}${batchim(name) ? '은' : '는'} 아직 지울 수 없어요`, lines: [blocked] })
  const { own } = countsOf(id, myPosts())
  ask({
    title: `${object(name)} 지울까요?`,
    lines: [own ? `안에 있던 글 ${own}편은 지워지지 않고 미분류로 옮겨져요.` : '안에 글이 없어요.', '지운 카테고리는 되돌릴 수 없어요.'],
    yes: '지우기',
    danger: true,
    done: () => {
      const next = copy(topics)
      const near = siblingsIn(next, homeOf(next, id))
      near.splice(near.findIndex((topic) => topic.id === id), 1)
      if (place.topic === id) Object.assign(place, start)
      keep(next)
      show()
      redrawIfOpen()
      say(`${object(name)} 지웠어요.`)
    },
  })
}

const naming = { id: '', parent: '', adding: false }
const stopNaming = () => Object.assign(naming, { id: '', parent: '', adding: false })

const nameField = (value, label) => `<form class="naming" data-naming><input name="name" value="${safe(value)}" maxlength="40" autocomplete="off" aria-label="${label}" placeholder="${label}"><p class="problem" role="alert" hidden></p></form>`

function sideRow(topic, posts, at) {
  if (naming.id === topic.id) return `<div class="topic" data-row="${topic.id}">${nameField(topic.name, '카테고리 이름')}</div>`
  const now = topic.id === at.page ? ' aria-current="page"' : topic.id === at.holds ? ' aria-current="true"' : ''
  const open = unfolded.has(topic.id)
  return `<div class="topic" data-row="${topic.id}"><a class="row" draggable="false" href="${address({ topic: topic.id })}" data-topic="${topic.id}"${now}><span class="name">${safe(topic.name)}</span><span class="count">${countOf(posts, topic.id)}</span></a>${topic.children.length ? `<button type="button" class="fold" data-unfold-topic="${topic.id}" aria-expanded="${open}" aria-label="${safe(topic.name)} 하위 카테고리">${icon('next')}</button>` : ''}<button type="button" class="topic-more" data-topic-menu="${topic.id}" aria-label="${safe(topic.name)} 메뉴" aria-haspopup="menu">${icon('more')}</button></div>`
}

function sideTree(posts, at) {
  const adding = (parent) => (naming.adding && naming.parent === parent ? `<li><div class="topic">${nameField('', '하위 카테고리 이름')}</div></li>` : '')
  const branches = each(topics, (topic) => {
    const inside = each(topic.children, (child) => `<li>${sideRow(child, posts, at)}</li>`) + adding(topic.id)
    return `<li>${sideRow(topic, posts, at)}${inside ? `<ul${unfolded.has(topic.id) ? '' : ' hidden'}>${inside}</ul>` : ''}</li>`
  })
  return branches || `<li><button type="button" class="row" data-window="categories">${icon('plus')}<span class="name">첫 카테고리 만들기</span></button></li>`
}

function focusNaming() {
  const field = side.querySelector('[data-naming] input')
  if (!field) return
  field.focus({ preventScroll: true })
  field.select()
  field.closest('.topic').scrollIntoView({ block: 'nearest' })
}

let turn = 0
function startNaming(next) {
  turn += 1
  Object.assign(naming, { id: '', parent: '', adding: false }, next)
  if (naming.parent) unfolded.add(naming.parent)
  show()
  focusNaming()
}

function finishNaming(field, again) {
  if (!(naming.id || naming.adding)) return
  turn += 1
  const name = cleaned(field.value)
  const { id, parent } = naming
  const old = id && findIn(topics, id).name
  if (!name || name === old) {
    stopNaming()
    return show()
  }
  const near = siblingsIn(topics, id ? homeOf(topics, id) : parent)
  if (near.some((topic) => topic.id !== id && cleaned(topic.name) === name)) {
    const problem = field.nextElementSibling
    problem.hidden = false
    problem.textContent = '같은 이름이 있어요.'
    field.setAttribute('aria-invalid', 'true')
    if (again) field.focus()
    else {
      stopNaming()
      show()
      say(`${quoted(name)}: 같은 이름이 있어 만들지 않았어요.`)
    }
    return
  }
  const next = copy(topics)
  if (id) findIn(next, id).name = name
  else siblingsIn(next, parent).push(fresh(name))
  if (id || !again) stopNaming()
  commit(next, id ? renamedWords(id) : `${object(name)} 만들었어요.`)
  turn += 1
  if (again && !id) focusNaming()
}

const topicMenu = document.createElement('div')
topicMenu.className = 'pop topic-menu'
topicMenu.id = 'topic-menu'
topicMenu.hidden = true
document.body.append(topicMenu)

function openTopicMenu(opener) {
  const id = opener.dataset.topicMenu
  topicMenu.innerHTML = `<button type="button" data-rename-topic="${id}">${icon('pen')}이름 바꾸기</button>
    ${homeOf(topics, id) ? '' : `<button type="button" data-add-under="${id}">${icon('plus')}하위 카테고리 추가</button>`}
    <button type="button" class="danger" data-delete-topic="${id}">${icon('trash')}지우기</button>
    <hr><button type="button" data-window="categories">${icon('gear')}카테고리 편집</button>`
  topicMenu.hidden = false
  opener.setAttribute('aria-expanded', 'true')
  opener.parentElement.dataset.held = ''
  const { left, bottom, top } = opener.getBoundingClientRect()
  const under = innerHeight - bottom > topicMenu.offsetHeight + 12
  topicMenu.style.left = `${Math.max(8, Math.min(left, root.clientWidth - topicMenu.offsetWidth - 8))}px`
  topicMenu.style.top = `${under ? bottom + 4 : Math.max(8, top - topicMenu.offsetHeight - 4)}px`
  topicMenu.querySelector('button').focus()
}

function releaseTopicMenu() {
  topicMenu.hidden = true
  for (const row of side.querySelectorAll('[data-held]')) {
    delete row.dataset.held
    row.querySelector('.topic-more')?.setAttribute('aria-expanded', 'false')
  }
}

document.addEventListener('click', (event) => {
  const target = event.target.closest('button')
  if (!target) return
  const { unfoldTopic, topicMenu: menu, renameTopic, addUnder, deleteTopic } = target.dataset
  if (unfoldTopic) {
    unfolded[unfolded.has(unfoldTopic) ? 'delete' : 'add'](unfoldTopic)
    show()
    side.querySelector(`[data-unfold-topic="${unfoldTopic}"]`).focus({ preventScroll: true })
  }
  if (menu) {
    const open = target.getAttribute('aria-expanded') === 'true'
    closePops()
    if (!open) openTopicMenu(target)
  }
  if (renameTopic) startNaming({ id: renameTopic })
  if (addUnder) startNaming({ adding: true, parent: addUnder })
  if (deleteTopic) {
    closePops()
    askDelete(deleteTopic)
  }
})

let pressing = false
addEventListener('pointerdown', () => (pressing = true), true)
addEventListener('pointerup', () => (pressing = false))
side.addEventListener('submit', (event) => {
  event.preventDefault()
  finishNaming(event.target.elements.name, true)
})
side.addEventListener('focusout', (event) => {
  if (!event.target.matches('[data-naming] input') || !document.hasFocus()) return
  const now = turn
  const finish = () => setTimeout(() => turn === now && finishNaming(event.target, false))
  if (pressing) addEventListener('pointerup', finish, { once: true })
  else finish()
})
side.addEventListener('keydown', (event) => {
  if (!event.target.matches('[data-naming] input')) return
  if (event.key !== 'Escape') return
  event.stopPropagation()
  stopNaming()
  show()
})
side.addEventListener('pointerdown', (event) => {
  const row = event.target.closest('a.row[data-topic]')?.closest('[data-row]')
  if (!row || event.button || event.pointerType !== 'mouse') return
  const id = row.dataset.row
  drag(event, {
    id,
    list: () => side.querySelector('.tree'),
    scroller: () => side.querySelector('.side-scroll'),
    tree: () => topics,
    unfold: (open) => {
      unfolded.add(open)
      show()
      side.querySelector(`[data-row="${id}"]`)?.setAttribute('data-lifted', '')
    },
    done: (goal) => {
      const next = put(topics, id, goal)
      if (same(topics, next)) return
      if (goal.parent) unfolded.add(goal.parent)
      const { name } = findIn(topics, id)
      const words = goal.parent ? `${quoted(findIn(topics, goal.parent).name)} 안으로 옮겼어요.` : '옮겼어요.'
      commit(next, `${object(name)} ${words}`)
    },
  })
})
side.addEventListener('mouseover', (event) => {
  const name = event.target.closest('.tree .row')?.querySelector('.name')
  if (name) name.parentElement.title = name.scrollWidth > name.clientWidth ? name.textContent : ''
})
