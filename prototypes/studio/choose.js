const decided = new Map()
const picks = new Set()
const deciding = (at) => `${form.elements.amount.value}-${at}`
const FILTERS = [['', '전체'], ['public', '공개'], ['private', '나만 보기']]
const isOpen = (post) => post.access !== 'private'
const filtered = (posts) => (place.only ? posts.filter((post) => isOpen(post) === (place.only === 'public')) : posts)
const signOf = (post) => (post.access === 'public' ? `<span class="access">${icon('globe')}공개</span>` : post.access === 'changed' ? `<span class="access changed">${icon('globe')}공개 · 고친 내용은 아직</span>` : '')
const pickBox = (post) => `<label class="pick-post"><input type="checkbox" data-pick-post="${post.place}" aria-label="${safe(post.title.trim() || '제목 없음')} 고르기"${picks.has(post.place) ? ' checked' : ''}></label>`

function filterRow(posts) {
  const chip = ([value, name]) => `<button type="button" data-only-show="${value}" aria-pressed="${place.only === value}">${name}<span class="count">${value ? posts.filter((post) => isOpen(post) === (value === 'public')).length : posts.length}</span></button>`
  return `<div class="filters"><div role="group" aria-label="공개 상태로 추리기">${each(FILTERS, chip)}</div><button type="button" class="start-picking" data-picking aria-pressed="${root.hasAttribute('data-picking')}">${root.hasAttribute('data-picking') ? '고르기 끝내기' : '여러 편 고르기'}</button></div>`
}

const pickedBar = document.createElement('div')
pickedBar.className = 'picked'
pickedBar.hidden = true
pickedBar.setAttribute('role', 'toolbar')
pickedBar.setAttribute('aria-label', '고른 글')
document.body.append(pickedBar)

function drawPicked() {
  pickedBar.hidden = !picks.size || writing
  root.toggleAttribute('data-some-picked', picks.size > 0)
  const those = myPosts().filter((post) => picks.has(post.place))
  pickedBar.innerHTML = `<b>${picks.size}편 골랐어요</b><button type="button" class="button" data-publish-picked${those.some((post) => post.access !== 'public') ? '' : ' disabled'}>발행</button><button type="button" class="button" data-hide-picked${those.some(isOpen) ? '' : ' disabled'}>비공개로</button><button type="button" class="round" data-unpick aria-label="고르기 풀기">${icon('close')}</button>`
}

function unpick() {
  picks.clear()
  root.removeAttribute('data-picking')
}

function decide(posts, to, words) {
  const before = posts.map((post) => [deciding(post.place), post.access])
  for (const post of posts) decided.set(deciding(post.place), to)
  unpick()
  show()
  undoable(words, () => {
    for (const [at, access] of before) decided.set(at, access)
    show()
  })
}

function publishPicked() {
  const those = myPosts().filter((post) => picks.has(post.place) && post.access !== 'public')
  const missing = (post) => [!post.title.trim() && '제목', !post.text && '본문', !post.topic && '카테고리'].filter(Boolean)
  const ready = those.filter((post) => !missing(post).length)
  const left = those.filter((post) => missing(post).length)
  const why = left.slice(0, 3).map((post) => `‘${post.title.trim() || `${post.text.slice(0, 18)}…`}’: ${missing(post).join(', ')} 없음`)
  if (left.length > 3) why.push(`그 밖에 ${left.length - 3}편`)
  if (!ready.length) return ask({ title: '아직 발행할 수 없어요', lines: ['발행하려면 제목, 본문, 카테고리가 있어야 해요.', ...why] })
  ask({
    title: `${ready.length}편을 발행할까요?`,
    lines: ['누구나 블로그에서 볼 수 있게 돼요.', ...(left.length ? [`${left.length}편은 빼고 발행해요.`, ...why] : [])],
    yes: '발행',
    done: () => decide(ready, 'public', `${ready.length}편을 발행했어요.`),
  })
}

document.addEventListener('change', (event) => {
  const { pickPost } = event.target.dataset
  if (pickPost === undefined) return
  picks[event.target.checked ? 'add' : 'delete'](Number(pickPost))
  drawPicked()
})
document.addEventListener('click', (event) => {
  const target = event.target.closest('button')
  if (!target) return
  const { dataset } = target
  if (dataset.onlyShow !== undefined) {
    Object.assign(place, { only: dataset.onlyShow, shown: BATCH })
    unpick()
    show()
    stage.querySelector(`[data-only-show="${dataset.onlyShow}"]`).focus({ preventScroll: true })
  }
  if ('picking' in dataset) {
    const on = !root.hasAttribute('data-picking')
    unpick()
    root.toggleAttribute('data-picking', on)
    show()
    stage.querySelector('[data-picking]').focus({ preventScroll: true })
  }
  if ('unpick' in dataset) {
    unpick()
    show()
  }
  if ('publishPicked' in dataset) publishPicked()
  if ('hidePicked' in dataset) {
    const those = myPosts().filter((post) => picks.has(post.place) && isOpen(post))
    decide(those, 'private', `${those.length}편을 비공개로 바꿨어요.`)
  }
})
