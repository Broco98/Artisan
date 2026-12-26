import type { VirtualElement } from '@floating-ui/dom'
import type { Editor } from '@tiptap/core'

const FIGURE_TOP = 40

export function firstLineOf(editor: Editor, position: number): VirtualElement | null {
  const block = position < 0 ? null : editor.view.nodeDOM(position)
  if (!(block instanceof HTMLElement)) return null
  return {
    getBoundingClientRect() {
      const { left, width } = block.getBoundingClientRect()
      const { top, height } = firstLineArea(block)
      return new DOMRect(left, top, width, height)
    },
  }
}

function firstLineArea(block: HTMLElement): { top: number; height: number } {
  const wholeArea = block.querySelector('[data-code-head], tr') ?? (block.matches('hr') ? block : null)
  if (wholeArea) return wholeArea.getBoundingClientRect()
  const line = block.matches('p, h1, h2, h3') ? block : block.querySelector('p, h1, h2, h3')
  if (!line) return { top: block.getBoundingClientRect().top, height: FIGURE_TOP }
  const style = getComputedStyle(line)
  return { top: line.getBoundingClientRect().top + parseFloat(style.paddingTop), height: parseFloat(style.lineHeight) }
}
