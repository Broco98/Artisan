const FIGURE_TOP = 40

const WITH_BLOCKS_INSIDE = 'li, blockquote, aside, [data-nested]'

export function firstLineOf(whole: HTMLElement): { top: number; height: number } {
  const first = whole.matches(WITH_BLOCKS_INSIDE) ? whole.firstElementChild : null
  const block = first instanceof HTMLElement ? first : whole
  const wholeArea = block.querySelector('[data-code-head], tr') ?? (block.matches('hr') ? block : null)
  if (wholeArea) return wholeArea.getBoundingClientRect()
  const line = block.matches('p, h1, h2, h3') ? block : block.querySelector('p, h1, h2, h3')
  if (!line) return { top: block.getBoundingClientRect().top, height: FIGURE_TOP }
  const style = getComputedStyle(line)
  return { top: line.getBoundingClientRect().top + parseFloat(style.paddingTop), height: parseFloat(style.lineHeight) }
}
