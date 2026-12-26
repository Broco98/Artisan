let folded = new Set()
const editing = { id: '', under: '', wrong: '' }
const stopEditing = () => Object.assign(editing, { id: '', under: '', wrong: '' })

const nameForm = (value, label) => `<form class="edit-form" data-edit-form><input name="name" value="${safe(value)}" maxlength="40" autocomplete="off" aria-label="${label}" placeholder="${label}"${editing.wrong ? ' aria-invalid="true"' : ''}><button type="button" class="button" data-stop-edit>취소</button><button class="button strong">저장</button>${editing.wrong ? `<p class="problem" role="alert">${editing.wrong}</p>` : ''}</form>`

function editRow(topic, posts) {
  const name = safe(topic.name)
  const turner = topic.children.length ? `<button type="button" class="turn-button" data-turn="${topic.id}" aria-expanded="${!folded.has(topic.id)}" aria-label="${name} 하위 카테고리">${icon('next')}</button>` : ''
  const lead = `<button type="button" class="grip" data-grip="${topic.id}" aria-label="${name} 옮기기" aria-describedby="grip-help">${icon('grip')}</button><span class="turn-slot">${turner}</span>`
  if (editing.id === topic.id) return `<div class="edit-row" data-row="${topic.id}">${lead}${nameForm(topic.name, '카테고리 이름')}</div>`
  return `<div class="edit-row" data-row="${topic.id}">${lead}<span class="name">${name}</span><span class="tally">글 ${countsOf(topic.id, posts).all}</span><span class="edit-actions">
      ${homeOf(topics, topic.id) ? '' : `<button type="button" class="round" data-add-child="${topic.id}" aria-label="${name}에 하위 카테고리 추가" title="하위 카테고리 추가">${icon('plus')}</button>`}
      <button type="button" class="round" data-rename="${topic.id}" aria-label="${name} 이름 바꾸기" title="이름 바꾸기">${icon('pen')}</button>
      <button type="button" class="round" data-remove="${topic.id}" aria-label="${name} 지우기" title="지우기">${icon('trash')}</button></span></div>`
}

function editList(posts) {
  const adding = (parent) => (editing.under === parent ? `<li><div class="edit-row"><span></span><span></span>${nameForm('', '하위 카테고리 이름')}</div></li>` : '')
  return each(topics, (topic) => {
    const inside = each(topic.children, (child) => `<li>${editRow(child, posts)}</li>`) + adding(topic.id)
    return `<li>${editRow(topic, posts)}${inside ? `<ul${folded.has(topic.id) ? ' hidden' : ''}>${inside}</ul>` : ''}</li>`
  })
}

windows.categories = () => `<div class="window-head"><h2 id="window-title" tabindex="-1">카테고리 편집</h2>${closeButton()}</div>
  <p class="unseen" id="grip-help">끌어서 순서와 자리를 바꿔요. 자판으로는 손잡이에서 화살표를 눌러요.</p>
  <div class="edit-scroll"><ul class="edit-list">${editList(myPosts())}</ul>${topics.length ? '' : '<p class="soft none">아직 카테고리가 없어요.</p>'}</div>
  <form class="add-line" data-add-line>${icon('plus')}<input name="name" maxlength="40" autocomplete="off" aria-label="새 카테고리 이름" placeholder="새 카테고리"><button class="button strong">추가</button><p class="problem" role="alert" hidden></p></form>`

function openCategories() {
  folded = new Set(topics.length > 24 ? topics.map(({ id }) => id) : [])
  stopEditing()
}

function redraw(selector) {
  const scrolled = pane.querySelector('.edit-scroll').scrollTop
  const typed = pane.querySelector('[data-add-line] input').value
  drawWindow()
  pane.querySelector('[data-add-line] input').value = typed
  pane.querySelector('.edit-scroll').scrollTop = scrolled
  const target = selector && pane.querySelector(selector)
  if (!target) return
  target.focus({ preventScroll: true })
  target.closest('[data-row], .edit-row')?.scrollIntoView({ block: 'nearest' })
}

const managing = () => pane.open && pane.dataset.kind === 'categories'
const redrawIfOpen = () => managing() && redraw()

function takenName(name, parent, id = '') {
  if (!siblingsIn(topics, parent).some((topic) => topic.id !== id && cleaned(topic.name) === name)) return ''
  return parent ? `${quoted(findIn(topics, parent).name)}에 같은 이름이 있어요.` : '맨 위 단계에 같은 이름이 있어요.'
}

function startEditing(next) {
  Object.assign(editing, { id: '', under: '', wrong: '' }, next)
  folded.delete(editing.under)
  redraw('[data-edit-form] input')
  pane.querySelector('[data-edit-form] input').select()
}

function saveName({ id, under }, typed, again) {
  const name = cleaned(typed)
  const topic = id && findIn(topics, id)
  const current = editing.id === id && editing.under === under
  if (!name || name === topic?.name) {
    if (current) stopEditing()
    return redraw(again && id ? `[data-rename="${id}"]` : '')
  }
  const wrong = takenName(name, id ? homeOf(topics, id) : under, id)
  if (wrong) {
    if (!again) {
      if (current) stopEditing()
      redraw()
      return say(`${quoted(name)}: ${wrong}`)
    }
    editing.wrong = wrong
    redraw('[data-edit-form] input')
    return (pane.querySelector('[data-edit-form] input').value = typed)
  }
  const next = copy(topics)
  if (id) findIn(next, id).name = name
  else siblingsIn(next, under).push(fresh(name))
  if (current && (id || !again)) stopEditing()
  editing.wrong = ''
  commit(next, id ? renamedWords(id) : `${object(name)} 만들었어요.`)
  redraw(id ? again && `[data-rename="${id}"]` : again && '[data-edit-form] input')
}

function keepTyped() {
  const field = pane.querySelector('[data-edit-form] input')
  if (field) saveName({ ...editing }, field.value, false)
}

function nudge(id, key) {
  const parent = homeOf(topics, id)
  const near = siblingsIn(topics, parent)
  const at = near.findIndex((topic) => topic.id === id)
  const goals = {
    ArrowUp: () => at > 0 && { parent, before: near[at - 1].id },
    ArrowDown: () => at < near.length - 1 && { parent, before: near[at + 2]?.id ?? '' },
    ArrowRight: () => !parent && at > 0 && { parent: near[at - 1].id, before: '' },
    ArrowLeft: () => parent && { parent: '', before: topics[topics.findIndex((topic) => topic.id === parent) + 1]?.id ?? '' },
  }
  const goal = goals[key]()
  if (goal) moveTopic(id, goal)
}

function moveTopic(id, goal) {
  const refused = refusal(topics, id, goal.parent)
  if (refused) return say(`${refused}.`)
  const next = put(topics, id, goal)
  if (same(topics, next)) return
  folded.delete(goal.parent)
  commit(next, `${object(findIn(topics, id).name)} 옮겼어요.`)
  redraw(`[data-grip="${id}"]`)
}

const clicks = {
  turn: (id) => {
    folded[folded.has(id) ? 'delete' : 'add'](id)
    redraw(`[data-turn="${id}"]`)
  },
  addChild: (id) => startEditing({ under: id }),
  rename: (id) => startEditing({ id }),
  remove: (id) => askDelete(id),
  stopEdit: () => {
    const { id, under } = editing
    stopEditing()
    redraw(id ? `[data-rename="${id}"]` : `[data-add-child="${under}"]`)
  },
}

pane.addEventListener('click', (event) => {
  const target = managing() && event.target.closest('button')
  const [action] = Object.keys(target?.dataset ?? {}).filter((name) => clicks[name])
  if (!action) return
  if (!target.closest('[data-edit-form]')) keepTyped()
  clicks[action](target.dataset[action])
})
pane.addEventListener(
  'submit',
  (event) => {
    if (!managing()) return
    event.preventDefault()
    event.stopImmediatePropagation()
    const field = event.target.elements.name
    if (event.target.matches('[data-edit-form]')) return saveName({ ...editing }, field.value, true)
    const name = cleaned(field.value)
    const wrong = name && takenName(name, '')
    const note = event.target.querySelector('.problem')
    note.hidden = !wrong
    note.textContent = wrong
    if (!name || wrong) return
    field.value = ''
    commit([...copy(topics), fresh(name)], `${object(name)} 만들었어요.`)
    redraw('[data-add-line] input')
    pane.querySelector('.edit-scroll').scrollTop = 1e6
  },
  true,
)
pane.addEventListener('mousedown', (event) => {
  if (event.target.closest('[data-edit-form] button')) event.preventDefault()
})
pane.addEventListener('focusout', (event) => {
  const edited = event.target.closest('[data-edit-form]')
  if (!edited || !document.hasFocus() || edited.contains(event.relatedTarget)) return
  const finish = () => setTimeout(() => edited.isConnected && keepTyped())
  if (pressing) addEventListener('pointerup', finish, { once: true })
  else finish()
})
pane.addEventListener('keydown', (event) => {
  if (!managing() || event.isComposing) return
  const { grip } = event.target.dataset
  if (grip && event.key.startsWith('Arrow')) {
    event.preventDefault()
    nudge(grip, event.key)
  }
  if (event.key !== 'Escape' || !event.target.closest('[data-edit-form]')) return
  event.preventDefault()
  event.stopPropagation()
  clicks.stopEdit()
})
pane.addEventListener('pointerdown', (event) => {
  const grip = managing() && !event.button && event.target.closest('[data-grip]')
  if (!grip) return
  const id = grip.dataset.grip
  drag(event, {
    id,
    list: () => pane.querySelector('.edit-list'),
    scroller: () => pane.querySelector('.edit-scroll'),
    tree: () => topics,
    unfold: (open) => {
      folded.delete(open)
      redraw()
      pane.querySelector(`[data-row="${id}"]`)?.setAttribute('data-lifted', '')
    },
    done: (goal) => moveTopic(id, goal),
  })
})
