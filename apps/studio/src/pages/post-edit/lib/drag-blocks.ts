import type { Editor } from '@tiptap/core'
import type { EditorView } from '@tiptap/pm/view'
import { areaOf, blockNearest, elementOf, leftEdge, ownArea } from './block-area'
import { chooseBlocks, undoneAtOnce } from './block-keys'
import { BlockSelection } from './block-selection'
import {
  canHoldBlocks,
  endOf,
  endOfFirstLine,
  firstLineIn,
  insideOf,
  isItem,
  parentOf,
  wholeBlocksBetween,
  type PlacedBlock,
} from './block-tree'
import { copyBlocks, copyInside, moveBlocks, moveInside } from './change-blocks'
import { followPointer, type Point } from './follow-pointer'

const NEST_FROM = 28
const OUT_FROM = 10
const INDENT = 24

interface Goal {
  to: number
  inside: boolean
  top: number
  left: number
  right: number
}

function leftInside(view: EditorView, block: PlacedBlock): number {
  const line = areaOf(view, firstLineIn(block)).left
  const { name } = block.node.type
  return name === 'paragraph' || name === 'nested' ? line + INDENT : line
}

function middleAbove(view: EditorView, { pos }: PlacedBlock, top: number): number {
  const { nodeBefore } = view.state.doc.resolve(pos)
  return nodeBefore ? (areaOf(view, { pos: pos - nodeBefore.nodeSize }).bottom + top) / 2 : top - 3
}

function middleBelow(view: EditorView, pos: number, bottom: number): number {
  return view.state.doc.resolve(pos).nodeAfter ? (bottom + areaOf(view, { pos }).top) / 2 : bottom + 3
}

function goalAt(view: EditorView, { x, y }: Point, ghostLeft: number): Goal | null {
  let block = blockNearest(view, y)
  if (!block) return null
  const { doc } = view.state
  const own = ownArea(view, block)
  const { right } = own
  if (y < own.top + own.height / 2)
    return { to: block.pos, inside: false, top: middleAbove(view, block, own.top), left: leftEdge(view, block), right }
  const hasInside = insideOf(block).length > 0
  if (hasInside || (canHoldBlocks(block.node) && x > own.left + NEST_FROM)) {
    const top = hasInside ? middleBelow(view, endOfFirstLine(block), own.bottom) : own.bottom + 3
    return { to: block.pos, inside: true, top, left: leftInside(view, block), right }
  }
  for (;;) {
    const parent = parentOf(doc, block.pos)
    const isLast = parent && wholeBlocksBetween(doc, endOf(block), endOf(parent) - 1).length === 0
    if (!isLast || ghostLeft > leftEdge(view, block) - OUT_FROM) break
    block = parent
  }
  const top = middleBelow(view, endOf(block), areaOf(view, block).bottom)
  return { to: endOf(block), inside: false, top, left: leftEdge(view, block), right }
}

function ghostOf(view: EditorView, blocks: PlacedBlock[]): HTMLElement {
  const ghost = document.createElement('div')
  const page = document.createElement('div')
  ghost.className = 'block-ghost artisan-editor'
  ghost.inert = true
  page.className = 'tiptap post-body'
  for (const block of blocks) {
    const element = elementOf(view, block.pos)
    if (!element) continue
    const copy = element.cloneNode(true) as HTMLElement
    copy.classList.remove('chosen-block')
    const list = isItem(block.node) ? (element.parentElement?.cloneNode(false) as HTMLElement | undefined) : undefined
    list?.append(copy)
    page.append(list ?? copy)
  }
  ghost.append(page)
  return ghost
}

export function dragBlocks(
  pressed: PointerEvent,
  { editor, pos, press, ended }: { editor: Editor; pos: number; press: () => void; ended: () => void },
) {
  const { view } = editor
  const line = document.createElement('div')
  line.className = 'block-line'
  let ghost: HTMLElement | undefined
  let blocks: PlacedBlock[] = []
  let goal: Goal | null = null
  let copying = false
  let grabbed = { x: 0, y: 0 }

  followPointer(pressed, {
    press,
    begin: (from) => {
      const { selection } = editor.state
      const alreadyChosen = selection instanceof BlockSelection && pos >= selection.from && pos < selection.to
      if (!alreadyChosen) chooseBlocks(editor, pos)
      const chosen = editor.state.selection
      blocks = chosen instanceof BlockSelection ? chosen.blocks : []
      if (blocks.length === 0) return
      const area = areaOf(view, blocks[0])
      const left = leftEdge(view, blocks[0])
      grabbed = { x: from.x - left, y: from.y - area.top }
      ghost = ghostOf(view, blocks)
      ghost.style.width = `${area.right - left}px`
      document.body.append(ghost, line)
    },
    move: (now, event) => {
      if (!ghost) return
      copying = event?.altKey ?? false
      ghost.style.translate = `${now.x - grabbed.x}px ${now.y - grabbed.y}px`
      document.documentElement.dataset.dragging = copying ? 'copy' : ''
      goal = goalAt(view, now, now.x - grabbed.x)
      const from = blocks[0].pos
      const end = endOf(blocks[blocks.length - 1])
      const leadsNowhere = ({ to, inside }: Goal) => {
        if (inside) return to >= from && to < end
        return copying ? to > from && to < end : to >= from && to <= end
      }
      if (goal && leadsNowhere(goal)) goal = null
      line.hidden = !goal
      if (!goal) return
      line.style.top = `${goal.top}px`
      line.style.left = `${goal.left}px`
      line.style.width = `${goal.right - goal.left}px`
    },
    end: (dropped) => {
      ghost?.remove()
      line.remove()
      if (dropped && goal) {
        const { tr } = editor.state
        const putInside = copying ? copyInside : moveInside
        const putBeside = copying ? copyBlocks : moveBlocks
        const span = (goal.inside ? putInside : putBeside)(tr, blocks, goal.to)
        if (span) undoneAtOnce(editor, tr.setSelection(BlockSelection.create(tr.doc, span.first, span.last)))
      }
      ended()
    },
  })
}
