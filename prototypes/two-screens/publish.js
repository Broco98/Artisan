function postTools(post) {
  const now = stateOf(post)
  const name = { private: '발행', changed: '다시 발행', public: '발행됨' }[now]
  const button = `<div class="holder publish-holder"><button type="button" class="button ${now === 'public' ? 'calm' : 'main-button'}" data-do="publish" aria-expanded="${state.publishing}">${name}</button>${state.publishing ? publishSheet(post) : ''}</div>`
  if (!isMine()) return `<button type="button" class="soft edit-here" data-do="lens" data-lens="mine">${icon('pen', 15)}고치기</button>${button}`
  return `<span class="saved">${state.saving ? '저장하는 중…' : '저장됨'}</span><button type="button" class="soft with-ideas" data-do="ideas" aria-pressed="${state.ideasOpen}">${icon('idea', 16)}<span>영감</span></button>${button}${postMenu(post)}`
}

function publishSheet(post) {
  const now = stateOf(post)
  const found = changesOf(post)
  const missing = [!post.title.trim() && '제목', !post.shelf && '카테고리', !textOf(post.body) && '본문'].filter(Boolean)
  const list = `<ul class="lines preview"><li><a><b>${titleOf(post)}</b><span class="name">${safe(shelfName(post.shelf))}</span><time>${dateOf(post.out?.at ?? Date.now())}</time></a></li></ul>`
  const parts = [found.title && '제목', found.shelf && '카테고리', found.cover && '표지', found.steps?.some((step) => step.kind !== 'same') && `본문 ${found.steps.filter((step) => step.kind !== 'same').length}곳`].filter(Boolean).join(', ')
  const heads = { private: '블로그에 내보내기', changed: '고친 내용 알리기', public: '독자가 보는 글과 같아요' }
  return `<section class="publish" role="dialog" aria-label="발행">
    <h2>${heads[now]}</h2>
    ${now === 'changed' ? `<p class="publish-changes">달라지는 것: ${parts}<button type="button" data-do="between">달라진 점 보기</button></p>` : ''}
    <p class="publish-label">블로그 목록에서는 이렇게 보입니다</p>${list}
    ${now === 'public' ? '' : `<div class="publish-shelf"><span>카테고리</span>${shelfPick(post, 'soft picked')}</div>`}
    <p class="publish-address">${icon('globe', 15)}${addressOf(post.id)}</p>
    ${missing.length ? `<p class="publish-missing">${missing.join(', ')}${/[가-힣]$/.test(missing.at(-1)) && (missing.at(-1).charCodeAt(missing.at(-1).length - 1) - 0xac00) % 28 ? '을' : '를'} 채우면 발행할 수 있어요.</p>` : ''}
    <footer>${now === 'private' ? '' : `<button type="button" class="button calm" data-do="take-back">나만 보기로</button>`}${now === 'changed' ? '<button type="button" class="button calm" data-do="put-back">공개된 글로 되돌리기</button>' : ''}<i></i>${now === 'public' ? `<button type="button" class="button calm" data-do="copy" data-id="${post.id}">주소 복사</button>` : `<button type="button" class="button main-button" data-do="send"${missing.length ? ' disabled' : ''}>${now === 'private' ? '블로그에 발행' : '다시 발행'}</button>`}</footer></section>`
}

Object.assign(acts, {
  publish() {
    state.publishing = !state.publishing
    shell.querySelector('.top-right').innerHTML = postTools(here())
  },
  between() {
    state.publishing = false
    acts.see({ id: state.at })
  },
  send() {
    const post = here()
    const first = !post.out
    post.out = { title: post.title.trim(), shelf: post.shelf, body: post.body, cover: post.cover, at: post.out?.at ?? Date.now(), again: first ? 0 : Date.now() }
    if (first) post.at = Date.now()
    Object.assign(state, { fresh: post.id, publishing: false, show: 'out' })
    moving(() => {
      state.lens = 'reader'
      history.replaceState(null, '', place())
      draw()
      scrollTo(0, 0)
    })
  },
  'take-back'() {
    undoable(() => {
      here().out = null
      Object.assign(state, { publishing: false, lens: 'mine', fresh: 0 })
    }, '이제 나만 봅니다')
    draw()
  },
  'put-back'() {
    undoable(() => {
      const { title, shelf, body, cover } = here().out
      Object.assign(here(), { title, shelf, body, cover })
      state.publishing = false
    }, '공개된 글로 되돌렸어요')
    draw()
  },
})
