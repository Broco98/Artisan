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
