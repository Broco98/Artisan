const stage = document.getElementById('blog')
const form = document.getElementById('switch')
const progress = document.getElementById('progress')

const OTHER_POSTS = 4
const LEAST_SECTIONS = 2
const MANY_SECTIONS = 12
const TAIL = ['plain', 'short', 'messy', 'long', 'code']
const amount = ['messy', '12', '3'].includes(asked.get('amount')) ? asked.get('amount') : 'messy'

const plainText = (html) => html.replace(/<[^>]*>/g, '').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&').replaceAll('`', '')

function colored(text) {
  const parts = /(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*")|\b(pub|async|fn|let|return|if|SELECT|FROM|WHERE|ORDER BY|DESC|DELETE|AS)\b/g
  let html = ''
  let end = 0
  for (const found of text.matchAll(parts)) {
    const kind = found[1] ? 'comment' : found[2] ? 'string' : 'keyword'
    html += `${safe(text.slice(end, found.index))}<span class="hl-${kind}">${safe(found[0])}</span>`
    end = found.index + found[0].length
  }
  return html + safe(text.slice(end))
}

function render(blocks) {
  const used = new Set()
  const sections = []
  const html = each(blocks, (block) => {
    if (typeof block === 'string') return block
    if ('code' in block) {
      return `<div data-code-block><div data-code-head><span class="name">${safe(block.language || 'code')}</span><button type="button" data-copy-code>복사</button></div><pre tabindex="0"><code>${block.language === 'text' ? safe(block.code) : colored(block.code)}</code></pre></div>`
    }
    const title = plainText(block.text)
    if (!title.trim()) return ''
    if (block.heading > 3) return `<h${block.heading}>${block.text}</h${block.heading}>`
    const slug = title.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/[\s-]+/g, '-') || '제목'
    let id = slug
    for (let suffix = 2; used.has(id); suffix += 1) id = `${slug}-${suffix}`
    used.add(id)
    sections.push({ id, title, deep: block.heading === 3 && sections.some((section) => !section.deep && section.top), top: block.heading === 2 })
    return `<h${block.heading} id="${safe(id)}"><a data-anchor href="#${safe(id)}" aria-hidden="true" tabindex="-1">#</a>${block.text.replace(/`([^`]*)`/g, '<code>$1</code>')}</h${block.heading}>`
  })
  return { html, sections }
}

const carried = () => ({ amount })
const state = (more) => new URLSearchParams({ ...carried(), ...frame(), ...more })
const address = (post) => `index.html?${state({ post: post.place })}`

function contents(sections, kind) {
  if (sections.length < LEAST_SECTIONS) return ''
  const tops = sections.filter((section) => section.top)
  const listed = kind === 'fold' && sections.length > MANY_SECTIONS && tops.length >= LEAST_SECTIONS ? tops : sections
  const links = each(listed, ({ id, title, deep }) => `<a href="#${safe(id)}"${deep ? ' class="deep"' : ''}>${safe(title)}</a>`)
  return kind === 'rail'
    ? `<aside class="rail"><nav aria-label="차례">${links}</nav></aside>`
    : `<details class="fold"><summary>차례<span class="count">${listed.length}</span>${icon('down')}</summary><nav aria-label="차례">${links}</nav></details>`
}

function ending(post, posts) {
  const same = posts.filter((other) => other.topic === post.topic)
  const others = same.filter((other) => other.place !== post.place).slice(0, OTHER_POSTS)
  const older = posts[post.place + 1]
  const newer = posts[post.place - 1]
  const step = (other, name, side) => (other ? `<a class="${side}" rel="${side}" href="${address(other)}"><small>${name}</small><b>${titleOf(other)}</b></a>` : '')
  return `${others.length ? `<section class="others"><div class="others-head"><h2><span class="name">${safe(topicOf(post.topic).name)}</span><span class="rest">의 다른 글</span></h2>${same.length > OTHER_POSTS + 1 ? `<a class="all" href="${homeAddress({ topic: post.topic })}">${same.length}편 모두 보기</a>` : ''}</div>
      <ul>${each(others, (other) => `<li><a href="${address(other)}"><b>${titleOf(other)}</b>${dateOf(other)}</a></li>`)}</ul></section>` : ''}
    ${older || newer ? `<nav class="steps" aria-label="이전 글과 다음 글">${step(older, '이전 글', 'prev')}${step(newer, '다음 글', 'next')}</nav>` : ''}`
}

function show() {
  const chosen = Object.fromEntries(new FormData(form))
  const posts = postsOf(amount, 'plain')
  const at = Math.min(Math.max(Number(asked.get('post')) || 0, 0), posts.length - 1)
  const title = leads[chosen.lead].title
  const post = title === undefined ? posts[at] : { ...posts[at], title }
  const cover = { auto: post.cover, yes: COVERS[0], no: '' }[chosen.cover]
  const { html, sections } = render(bodies[chosen.body === 'auto' ? TAIL[at % TAIL.length] : chosen.body])
  document.title = `${post.title.trim() || '제목 없음'} · ${blog.name}`
  drawNav(posts, { holds: post.topic })
  stage.innerHTML = `<div class="page">
    <main class="reading">
      <article>
        <header>
          <div class="headline"><p class="meta"><span class="path">${each(pathOf(post), (topic) => `<a class="name" href="${homeAddress({ topic: topic.id })}">${safe(topic.name)}</a>`)}</span>${dateOf(post)}<span>${minutesOf(post)} 읽기</span></p><button type="button" class="round" data-copy-link aria-label="링크 복사">${icon('link')}</button></div>
          <h1${isLong(post) ? ' class="long"' : ''}>${titleOf(post)}</h1>
          ${cover ? `<img class="cover" src="${coverOf(cover)}" alt="">` : ''}
        </header>
        ${contents(sections, 'fold')}
        <div class="post-body">${html}</div>
      </article>
      ${contents(sections, 'rail')}
    </main>
    <footer class="end">${ending(post, posts)}<p class="made">Artisan으로 만든 블로그</p></footer></div>`
  for (const list of stage.querySelectorAll('.post-body ol')) list.style.setProperty('--digits', String(list.start + list.children.length - 1).length)
  history.replaceState(null, '', `?${state({ ...chosen, post: at })}${location.hash}`)
  follow()
}

let picked = ''
function follow() {
  const reach = root.scrollHeight - innerHeight
  progress.style.scale = `${reach > 0 ? Math.min(scrollY / reach, 1) : 0} 1`
  const headings = [...stage.querySelectorAll('.post-body [id]')]
  if (!headings.length) return
  const passed = headings.filter((heading) => heading.getBoundingClientRect().top < 80)
  const current = picked || passed.at(-1)?.id
  for (const link of stage.querySelectorAll('.rail a')) {
    const here = decodeURIComponent(link.hash.slice(1)) === current
    if (here === link.hasAttribute('aria-current')) continue
    link.toggleAttribute('aria-current', here)
    if (!here) continue
    link.setAttribute('aria-current', 'location')
    const rail = link.parentElement
    rail.scrollTop = link.offsetTop - rail.clientHeight / 2
  }
}

const copy = async (text, done) => say((await navigator.clipboard.writeText(text).then(() => true, () => false)) ? done : '복사하지 못했습니다.')

stage.addEventListener('click', (event) => {
  const target = event.target.closest('a, button')
  if (!target) return
  if ('copyLink' in target.dataset) {
    copy(location.href, '링크를 복사했습니다.')
  } else if ('copyCode' in target.dataset) {
    copy(target.closest('[data-code-block]').querySelector('pre').textContent, '코드를 복사했습니다.')
  } else if (target.hash) {
    picked = decodeURIComponent(target.hash.slice(1))
    target.closest('details')?.removeAttribute('open')
  }
})
for (const move of ['wheel', 'touchmove', 'keydown']) addEventListener(move, () => (picked = ''), { passive: true })
addEventListener('scroll', follow, { passive: true })
addEventListener('resize', follow)
form.addEventListener('change', (event) => {
  root.dataset.tone = form.elements.tone.value
  if (event.target.name === 'tone') return show()
  history.replaceState(null, '', location.search)
  show()
  scrollTo(0, 0)
})

restore(form)
root.dataset.tone = form.elements.tone.value
show()
if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView()
