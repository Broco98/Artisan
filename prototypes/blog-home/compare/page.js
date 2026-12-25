const root = document.documentElement
const stage = document.getElementById('blog')
const form = document.getElementById('switch')
const toast = document.getElementById('toast')
const place = { topic: '', oldest: false }

const icons = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/>',
  sort: '<path d="M7 4v16M3 16l4 4 4-4M13 6h8M13 12h6M13 18h4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
}
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`

const parentOf = (id) => topics.find((topic) => topic.id === id || topic.children.some((child) => child.id === id))
const nameOf = (id) => topics.flatMap((topic) => [topic, ...topic.children]).find((topic) => topic.id === id).name
const covers = (topic, post) => post.topic === topic || parentOf(post.topic).id === topic
const pathOf = (post) => (parentOf(post.topic).id === post.topic ? nameOf(post.topic) : `${parentOf(post.topic).name} › ${nameOf(post.topic)}`)
const dateOf = (post) => post.date.split('-').map(Number)
const fullDate = (post) => `<time datetime="${post.date}">${dateOf(post)[0]}. ${dateOf(post)[1]}. ${dateOf(post)[2]}.</time>`
const meta = (post) => `<p class="meta"><span class="path">${pathOf(post)}</span>${fullDate(post)}<span>${post.minutes}분 읽기</span></p>`
const picture = (post) => `<img src="../../../apps/server/static/covers/${post.cover}.svg" alt="">`

function topicLink(id, name, count) {
  const current = place.topic === id
  return `<a href="#" data-topic="${id}"${current ? ' aria-current="page"' : ''}>${name}<span class="count">${count}</span></a>`
}

function topicBar(all) {
  const opened = place.topic && parentOf(place.topic)
  const shown = topics.filter((topic) => all.some((post) => covers(topic.id, post)))
  const children = opened ? opened.children.filter((child) => all.some((post) => covers(child.id, post))) : []
  const count = (id) => all.filter((post) => covers(id, post)).length
  const top = shown.map((topic) => {
    const holds = opened === topic && place.topic !== topic.id
    return topicLink(topic.id, topic.name, count(topic.id)).replace('<a ', holds ? '<a class="holds" ' : '<a ')
  })
  return `<nav class="topics" aria-label="카테고리"><div>${topicLink('', '전체 글', all.length)}${top.join('')}</div>${children.length ? `<div class="children">${children.map((child) => topicLink(child.id, child.name, count(child.id))).join('')}</div>` : ''}</nav>`
}

function topicTree(all) {
  const count = (id) => all.filter((post) => covers(id, post)).length
  const branch = (topic) => `<li>${topicLink(topic.id, topic.name, count(topic.id))}${topic.children?.length ? `<ul>${topic.children.filter((child) => count(child.id)).map(branch).join('')}</ul>` : ''}</li>`
  return `<ul class="tree"><li>${topicLink('', '전체 글', all.length)}</li>${topics.filter((topic) => count(topic.id)).map(branch).join('')}</ul>`
}

const themeButton = () => {
  const dark = root.dataset.theme === 'dark'
  return `<button type="button" class="round" data-flip aria-label="${dark ? '밝은 테마로 바꾸기' : '어두운 테마로 바꾸기'}">${icon(dark ? 'sun' : 'moon')}</button>`
}
const sortButton = () => {
  const order = place.oldest ? '오래된순' : '최신순'
  return `<button type="button" class="sort" data-sort aria-label="정렬: ${order}">${icon('sort')}<span>${order}</span></button>`
}
const intro = () => `<div><h1>${blog.name}</h1><p class="tagline">${blog.tagline}</p><p>${blog.intro}</p></div>`
const foot = () => '<footer class="foot">Artisan으로 만든 블로그</footer>'

const views = {
  read(all, list) {
    const [first, ...rest] = list
    const months = Map.groupBy(rest, (post) => post.date.slice(0, 7))
    const past = [...months].map(([month, inside]) => {
      const [year, number] = month.split('-').map(Number)
      return `<section class="month"><h3>${year}년 ${number}월</h3><ul>${inside.map((post) => `<li><a href="#" data-post><span class="day">${dateOf(post)[2]}일</span><b>${post.title}</b><span class="where">${pathOf(post)}</span></a></li>`).join('')}</ul></section>`
    }).join('')
    return `<div class="read">
      <header class="head">${intro()}${themeButton()}</header>
      <main>
        ${topicBar(all)}
        <article class="opening">${meta(first)}<h2><a href="#" data-post>${first.title}</a></h2><div class="prose">${first.text.map((part) => `<p>${part}</p>`).join('')}</div><a class="more" href="#" data-post>이어 읽기${icon('arrow')}</a></article>
        ${rest.length ? `<div class="past-head"><h2>다른 글</h2>${sortButton()}</div>${past}` : ''}
      </main>${foot()}</div>`
  },
  cover(all, list) {
    const [first, ...rest] = list
    const front = (post) => (post.cover ? picture(post) : `<p>${post.text[0]}</p>`)
    return `<div class="covers">
      <header class="head">${intro()}${themeButton()}</header>
      <main>
        <div class="tools">${topicBar(all)}${sortButton()}</div>
        <a class="lead${first.cover ? '' : ' words'}" href="#" data-post>${first.cover ? picture(first) : ''}<div><div>${meta(first)}<h2>${first.title}</h2></div><p class="excerpt">${first.text[0]}</p></div></a>
        <ul class="grid">${rest.map((post) => `<li><a href="#" data-post><div class="front${post.cover ? '' : ' words'}">${front(post)}</div><h3>${post.title}</h3>${meta(post)}</a></li>`).join('')}</ul>
      </main>${foot()}</div>`
  },
  shelf(all, list) {
    const here = place.topic ? nameOf(place.topic) : '전체 글'
    return `<div class="shelf">
      <aside>
        <div class="owner"><span class="seal" aria-hidden="true">b</span><div><h1>${blog.name}</h1><p>${blog.tagline}</p></div>${themeButton()}</div>
        <details open><summary>${icon('menu')}카테고리<span class="count">${here}</span></summary><nav aria-label="카테고리">${topicTree(all)}</nav></details>
        ${foot()}
      </aside>
      <main>
        ${place.topic ? '' : `<p class="about">${blog.intro}</p>`}
        <div class="past-head"><h2>${here}<span class="count">${list.length}</span></h2>${sortButton()}</div>
        <ul class="rows">${list.map((post) => `<li><a href="#" data-post${post.cover ? '' : ' class="plain"'}><div>${meta(post)}<h3>${post.title}</h3><p class="excerpt">${post.text[0]}</p></div>${post.cover ? picture(post) : ''}</a></li>`).join('')}</ul>
      </main></div>`
  },
}

function show() {
  const chosen = Object.fromEntries(new FormData(form))
  root.dataset.theme = chosen.theme
  const all = posts.slice(0, Number(chosen.amount))
  if (place.topic && !all.some((post) => covers(place.topic, post))) place.topic = ''
  const list = all.filter((post) => !place.topic || covers(place.topic, post))
  if (place.oldest) list.reverse()
  stage.innerHTML = views[chosen.view](all, list)
  if (matchMedia('(max-width: 860px)').matches) stage.querySelector('details')?.removeAttribute('open')
  const state = new URLSearchParams(chosen)
  if (place.topic) state.set('topic', place.topic)
  history.replaceState(null, '', `?${state}`)
}

for (const [name, value] of new URLSearchParams(location.search)) {
  if (name === 'topic' && parentOf(value)) place.topic = value
  const choice = [...form.elements].find((input) => input.name === name && input.value === value)
  if (choice) choice.checked = true
}

form.addEventListener('change', () => {
  show()
  scrollTo(0, 0)
})

stage.addEventListener('click', (event) => {
  const target = event.target.closest('a, button')
  if (!target) return
  event.preventDefault()
  if ('post' in target.dataset) {
    toast.textContent = '글 페이지는 홈을 정한 뒤에 만듭니다.'
    toast.classList.add('on')
    clearTimeout(toast.timer)
    toast.timer = setTimeout(() => toast.classList.remove('on'), 2500)
    return
  }
  let again = '[data-sort]'
  if ('topic' in target.dataset) {
    place.topic = target.dataset.topic
    again = `[data-topic="${place.topic}"]`
  } else if ('flip' in target.dataset) {
    form.elements.theme.value = root.dataset.theme === 'dark' ? 'light' : 'dark'
    again = '[data-flip]'
  } else {
    place.oldest = !place.oldest
  }
  show()
  stage.querySelector(again)?.focus({ preventScroll: true })
})

show()
