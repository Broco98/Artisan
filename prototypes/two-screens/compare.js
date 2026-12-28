function blocksOf(html) {
  const box = document.createElement('template')
  box.innerHTML = html
  return [...box.content.children].map((block) => {
    const text = block.textContent.replace(/\u00a0/g, ' ').trim()
    const outer = block.outerHTML.replace(/&nbsp;/g, ' ').replace(/<br>/g, '')
    return { tag: block.tagName, text, outer, plain: ['P', 'H2', 'H3'].includes(block.tagName) }
  }).filter((block) => block.text || ['HR', 'FIGURE'].includes(block.tag))
}

function aligned(before, after, same) {
  const longest = Array.from({ length: before.length + 1 }, () => new Array(after.length + 1).fill(0))
  for (let i = before.length - 1; i >= 0; i--) for (let j = after.length - 1; j >= 0; j--) longest[i][j] = same(before[i], after[j]) ? longest[i + 1][j + 1] + 1 : Math.max(longest[i + 1][j], longest[i][j + 1])
  const steps = []
  let i = 0
  let j = 0
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && same(before[i], after[j])) steps.push({ kind: 'same', was: before[i++], now: after[j++] })
    else if (j >= after.length || (i < before.length && longest[i + 1][j] >= longest[i][j + 1])) steps.push({ kind: 'gone', was: before[i++] })
    else steps.push({ kind: 'came', now: after[j++] })
  }
  return steps
}

const plainText = (text) => text.replace(/[&<>"]/g, (letter) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[letter])

function wordsBetween(was, now) {
  const words = (text) => text.split(/(\s+)/).filter(Boolean)
  const runs = []
  aligned(words(was), words(now), (a, b) => a === b).forEach(({ kind, was: old, now: fresh }) => {
    const text = fresh ?? old
    if (runs.at(-1)?.kind === kind) runs.at(-1).text += text
    else runs.push({ kind, text })
  })
  const joined = []
  runs.forEach((run, at) => {
    const between = run.kind === 'same' && !run.text.trim() && at > 0 && at < runs.length - 1
    const last = joined.at(-1)
    if (run.kind === 'same' && !between) return joined.push({ kind: 'same', text: run.text })
    const pair = last?.kind === 'pair' ? last : joined[joined.push({ kind: 'pair', gone: '', came: '' }) - 1]
    if (run.kind !== 'came') pair.gone += run.text
    if (run.kind !== 'gone') pair.came += run.text
  })
  const shown = joined.flatMap((run) => (run.kind === 'same' ? [run] : [...[{ kind: 'gone', text: run.gone.trim() }, { kind: 'came', text: run.came.trim() }].filter((one) => one.text), { kind: 'same', text: /\s$/.test(run.came || run.gone) ? ' ' : '' }]))
  return shown.map(({ kind, text }) => (kind === 'same' ? plainText(text) : kind === 'gone' ? `<del>${plainText(text)}</del>` : `<ins>${plainText(text)}</ins>`)).join('')
}

function likeness(a, b) {
  const words = new Set(a.split(/\s+/))
  const other = b.split(/\s+/)
  return other.filter((word) => words.has(word)).length / Math.max(words.size, other.length)
}

function differences(was, now) {
  const steps = aligned(blocksOf(was.body), blocksOf(now.body), (a, b) => a.outer === b.outer)
  const shown = []
  for (let at = 0; at < steps.length; at++) {
    if (steps[at].kind === 'same') {
      shown.push(steps[at])
      continue
    }
    const run = []
    while (at < steps.length && steps[at].kind !== 'same') run.push(steps[at++])
    at--
    const gone = run.filter((step) => step.kind === 'gone')
    run.filter((step) => step.kind === 'came').forEach((step) => {
      const match = gone.findIndex((old) => !old.used && old.was.tag === step.now.tag && old.was.plain && likeness(old.was.text, step.now.text) > 0.3)
      if (match < 0) return shown.push(step)
      gone[match].used = true
      gone.slice(0, match).filter((old) => !old.used).forEach((old) => {
        old.used = true
        shown.push(old)
      })
      shown.push({ kind: 'changed', was: gone[match].was, now: step.now })
    })
    shown.push(...gone.filter((old) => !old.used))
  }
  const title = was.title !== now.title
  const shelf = was.shelf !== now.shelf
  const cover = was.cover !== now.cover
  return { steps: shown, title, shelf, cover, count: shown.filter((step) => step.kind !== 'same').length + (title ? 1 : 0) + (shelf ? 1 : 0) + (cover ? 1 : 0) }
}

const comparisons = new WeakMap()
function changesOf(post) {
  if (!post.out) return { steps: [], count: 0 }
  const key = `${post.title}\n${post.shelf}\n${post.cover}\n${post.body}`
  const known = comparisons.get(post.out)
  if (known?.key === key) return known.found
  const found = post.body === post.out.body && post.title === post.out.title && post.shelf === post.out.shelf && post.cover === post.out.cover ? { steps: [], count: 0 } : differences(post.out, post)
  comparisons.set(post.out, { key, found })
  return found
}
const stateOf = (post) => (!post.out ? 'private' : changesOf(post).count ? 'changed' : 'public')
