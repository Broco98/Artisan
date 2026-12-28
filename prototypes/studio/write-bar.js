const quick = document.createElement('div')
quick.className = 'quick'
quick.hidden = true
quick.setAttribute('role', 'toolbar')
quick.setAttribute('aria-label', '고른 글자 서식')
const beside = document.createElement('div')
beside.className = 'beside'
beside.hidden = true
document.body.append(quick, beside)

const writtenBody = () => stage.querySelector('.post-body')
const styleButtons = () => `${each(styles, ([style, name, sign]) => `<button type="button" data-style="${style}" aria-label="${name}" title="${name}">${sign}</button>`)}<button type="button" data-later="인라인 코드" aria-label="인라인 코드" title="인라인 코드">${icon('code')}</button><button type="button" data-later="링크 넣기" aria-label="링크" title="링크">${icon('link')}</button>`
const headingButtons = () => each(kinds.slice(1, 4), ([tag, name, level]) => `<button type="button" class="heading" data-kind="${tag}" aria-label="${name}" title="${name}">H${level}</button>`)
const lowTools = () => `<div class="tooling low" role="toolbar" aria-label="글자 서식"><button type="button" class="insert" data-blocks aria-expanded="false" aria-controls="blocks">${icon('plus')}블록</button><span class="gap"></span>${headingButtons()}<span class="gap"></span>${styleButtons()}</div>`

function blockAt(node) {
  const body = writtenBody()
  let block = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node
  while (block && block.parentElement !== body) block = block.parentElement
  return block
}

function kindOf(block) {
  const tag = block?.tagName.toLowerCase()
  const aliases = { ul: 'insertUnorderedList', ol: 'insertOrderedList' }
  return kinds.find(([kind]) => kind === (aliases[tag] ?? tag))?.[1] ?? '문단'
}

let pressed = false
function placeQuick() {
  const selected = getSelection()
  const body = writtenBody()
  const wanted = writing && matchMedia('(min-width: 721px)').matches
  if (!wanted || pressed || pane.open || selected.isCollapsed || !selected.toString().trim() || !body?.contains(selected.anchorNode) || !body.contains(selected.focusNode)) {
    if (blocks.hidden || !wanted) quick.hidden = true
    return
  }
  const range = selected.getRangeAt(0)
  quick.innerHTML = `<button type="button" class="kind" data-blocks aria-expanded="false" aria-controls="blocks">${kindOf(blockAt(range.startContainer))}${icon('down')}</button><span class="gap"></span>${styleButtons()}`
  for (const button of quick.querySelectorAll('[data-style]')) button.setAttribute('aria-pressed', String(document.queryCommandState(button.dataset.style)))
  quick.hidden = false
  const [first] = range.getClientRects()
  const box = range.getBoundingClientRect()
  const above = (first ?? box).top - quick.offsetHeight - 8
  const low = bar.getBoundingClientRect().bottom + 4
  quick.style.left = `${Math.max(8, Math.min((first ?? box).left, root.clientWidth - quick.offsetWidth - 8))}px`
  quick.style.top = `${above > low ? above : Math.min(box.bottom + 8, innerHeight - quick.offsetHeight - 8)}px`
}

function placeBeside(block) {
  if (!block) return (beside.hidden = true)
  if (beside.block === block && !beside.hidden) return
  beside.block = block
  beside.innerHTML = `<button type="button" data-insert-here aria-label="아래에 블록 더하기" title="아래에 블록 더하기">${icon('plus')}</button><button type="button" data-later="블록 끌기" aria-label="블록 옮기기" title="끌어서 옮기기">${icon('grip')}</button>`
  beside.hidden = false
  const line = document.createRange()
  line.selectNodeContents(block)
  const text = [...line.getClientRects()].find(({ width, height }) => width && height)
  const { left, top } = block.getBoundingClientRect()
  const middle = text && text.height < 60 ? text.top + text.height / 2 : top + 14
  beside.style.left = `${left + scrollX - beside.offsetWidth - 6}px`
  beside.style.top = `${middle + scrollY - beside.offsetHeight / 2}px`
}

document.addEventListener('pointerdown', (event) => {
  pressed = !event.target.closest('.quick, .pop')
  if (pressed) quick.hidden = true
})
document.addEventListener('pointerup', () => {
  pressed = false
  setTimeout(placeQuick)
})
document.addEventListener('mousedown', (event) => {
  if (event.target.closest('.quick button, .beside button')) event.preventDefault()
})
document.addEventListener('selectionchange', () => blocks.hidden && placeQuick())
document.addEventListener('mousemove', (event) => {
  if (!writing || event.target.closest?.('.beside')) return
  const body = writtenBody()
  const box = body?.getBoundingClientRect()
  if (!box || event.clientX < box.left - 80 || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom || pane.open) return placeBeside(null)
  const over = [...body.children].find((block) => event.clientY <= block.getBoundingClientRect().bottom + 4)
  placeBeside(over)
})
document.addEventListener('click', (event) => {
  if (!event.target.closest('[data-insert-here]')) return
  const paragraph = document.createElement('p')
  paragraph.append(document.createElement('br'))
  beside.block.after(paragraph)
  writtenBody().focus({ preventScroll: true })
  getSelection().collapse(paragraph, 0)
  beside.hidden = true
  keepCaret()
  closePops()
  openBlocks(paragraph.getBoundingClientRect())
  event.stopImmediatePropagation()
})
addEventListener('scroll', () => {
  root.toggleAttribute('data-scrolled', scrollY > 8)
  if (!quick.hidden) placeQuick()
}, { passive: true })
addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !quick.hidden && blocks.hidden) quick.hidden = true
})
function followKeyboard() {
  root.style.setProperty('--keyboard', `${Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop)}px`)
}
visualViewport.addEventListener('resize', followKeyboard)
visualViewport.addEventListener('scroll', followKeyboard)
