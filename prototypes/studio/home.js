const HOME_FIELDS = [
  ['name', '블로그 이름', '블로그 이름을 적어 주세요', 60],
  ['tagline', '한 줄 소개', '한 줄 소개를 적어 보세요', 80],
  ['intro', '소개', '어떤 글을 쓰는 곳인지 소개해 보세요', 300],
]
const EXAMPLES = { github: 'https://github.com/broco', threads: 'https://www.threads.net/@broco' }
let homeDraft = null
let linkOpen = ''
let linkWrong = ''

function homeNow() {
  blog.addresses ??= Object.fromEntries(Object.keys(sites).map((site) => [site, blog.links?.includes(site) ? EXAMPLES[site] : '']))
  return { name: blog.name, tagline: blog.tagline ?? '', intro: blog.intro ?? '', ...blog.addresses }
}
const homeShown = () => homeDraft ?? homeNow()
const homeChanged = () => JSON.stringify(homeShown()) !== JSON.stringify(homeNow())

function homeActions() {
  if (!homeChanged()) return `<button type="button" class="button strong" data-later="블로그에서 보기">${icon('out')}블로그에서 보기</button>`
  return `<span class="soft">아직 나만 보여요</span><button type="button" class="button" data-home-reset>되돌리기</button><button type="button" class="button primary" data-home-apply${homeShown().name.trim() ? '' : ' disabled'}>블로그에 적용</button>`
}

function linkChips(shown) {
  return each(Object.entries(sites), ([site, { name, logo }]) => `<button type="button" class="link-chip${shown[site] ? '' : ' none-yet'}" data-home-link="${site}" aria-expanded="${linkOpen === site}">${shown[site] ? `<svg class="logo" viewBox="0 0 16 16" aria-hidden="true"><path d="${logo}"/></svg>${name}` : `${icon('plus')}${name} 링크`}</button>`)
}

function linkForm(shown) {
  if (!linkOpen) return ''
  const { name } = sites[linkOpen]
  return `<form class="home-link" data-home-link-form><input name="address" inputmode="url" autocomplete="off" value="${safe(shown[linkOpen])}" aria-label="${name} 주소" placeholder="${EXAMPLES[linkOpen].replace('broco', '아이디')}"${linkWrong ? ' aria-invalid="true"' : ''}><button class="button strong">확인</button>${shown[linkOpen] ? '<button type="button" class="button" data-home-unlink>빼기</button>' : ''}${linkWrong ? `<p class="problem" role="alert">${linkWrong}</p>` : ''}</form>`
}

function homePage(posts) {
  const seen = posts.filter((post) => post.access !== 'private' && post.topic)
  const shown = homeShown()
  const days = seen.length ? writingDays(seen) : null
  return `<div class="page home"><main>
    <div class="home-head"><div><h1>홈</h1><p class="soft">블로그에 들어온 사람이 처음 보는 화면이에요. 글자를 눌러 바로 고쳐요.</p></div><div class="home-actions" role="status">${homeActions()}</div></div>
    <section class="profile" aria-label="소개">
      <span class="mark" aria-hidden="true">${safe([...shown.name.trim()][0]?.toUpperCase() ?? '')}</span>
      ${each(HOME_FIELDS, ([field, label, hint, most]) => `<textarea class="home-${field}" data-home-field="${field}" rows="1" maxlength="${most}" aria-label="${label}" placeholder="${hint}">${safe(shown[field])}</textarea>`)}
      <div class="links">${linkChips(shown)}</div>${linkForm(shown)}
    </section>
    <p class="automatic">아래는 발행한 글로 저절로 채워져요</p>
    ${days ? `${facts(seen, days)}${record(seen, days)}<section class="block" aria-labelledby="recent-title"><div class="block-head"><h2 id="recent-title">최근 글</h2></div><ul class="lines">${each(seen.slice(0, 5), (post) => `<li><a href="${address({ post: post.place })}"><b>${titleOf(post)}</b><span class="name">${safe(nameOf(post.topic))}</span>${dateOf(post)}</a></li>`)}</ul></section>` : '<p class="soft nothing-yet">글을 발행하면 글 수, 글쓰기 기록, 최근 글이 여기에 나와요.</p>'}
  </main></div>`
}

function fitHome() {
  for (const field of stage.querySelectorAll('[data-home-field]')) grow(field)
  stage.querySelector('.record-scroll')?.scrollTo(1e6, 0)
}

function redrawHome(selector) {
  show()
  stage.querySelector(selector)?.focus({ preventScroll: true })
}

document.getElementById('studio').addEventListener('input', (event) => {
  const { homeField } = event.target.dataset
  if (!homeField) return
  homeDraft = { ...homeShown(), [homeField]: event.target.value.replace(/\n/g, ' ') }
  grow(event.target)
  stage.querySelector('.home-actions').innerHTML = homeActions()
  stage.querySelector('.profile .mark').textContent = [...homeDraft.name.trim()][0]?.toUpperCase() ?? ''
})
document.getElementById('studio').addEventListener('keydown', (event) => {
  if (event.isComposing) return
  if (event.key === 'Enter' && event.target.matches('[data-home-field]')) event.preventDefault()
  if (event.key === 'Escape' && event.target.closest('[data-home-link-form]')) {
    const site = linkOpen
    linkOpen = linkWrong = ''
    redrawHome(`[data-home-link="${site}"]`)
  }
})
document.getElementById('studio').addEventListener('submit', (event) => {
  if (!event.target.matches('[data-home-link-form]')) return
  event.preventDefault()
  const typed = event.target.elements.address.value.trim()
  const site = linkOpen
  const full = !typed || /^https?:\/\//i.test(typed) ? typed : `https://${typed}`
  if (full && !(URL.canParse(full) && new URL(full).hostname.includes('.'))) {
    linkWrong = '주소를 다시 확인해 주세요.'
    redrawHome('[data-home-link-form] input')
    return (stage.querySelector('[data-home-link-form] input').value = typed)
  }
  homeDraft = { ...homeShown(), [site]: full }
  linkOpen = linkWrong = ''
  redrawHome(`[data-home-link="${site}"]`)
})
document.getElementById('studio').addEventListener('click', (event) => {
  const target = event.target.closest('button')
  if (!target) return
  const { homeLink, view } = target.dataset
  if (view) {
    recordView = view
    redrawHome(`[data-view="${view}"]`)
  }
  if (homeLink) {
    linkOpen = linkOpen === homeLink ? '' : homeLink
    linkWrong = ''
    redrawHome(linkOpen ? '[data-home-link-form] input' : `[data-home-link="${homeLink}"]`)
  }
  if ('homeUnlink' in target.dataset) {
    const site = linkOpen
    homeDraft = { ...homeShown(), [site]: '' }
    linkOpen = ''
    redrawHome(`[data-home-link="${site}"]`)
  }
  if ('homeReset' in target.dataset) {
    homeDraft = null
    linkOpen = ''
    redrawHome('.home-actions button')
  }
  if ('homeApply' in target.dataset) {
    const { name, tagline, intro, ...addresses } = homeDraft
    Object.assign(blog, { name: cleaned(name), tagline: cleaned(tagline), intro: cleaned(intro), addresses })
    homeDraft = null
    redrawHome('.home-actions button')
    say('블로그에 적용했어요.')
  }
})
