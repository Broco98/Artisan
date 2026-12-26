import type { Editor } from '@tiptap/core'
import { Selection } from '@tiptap/pm/state'
import { areaOf, ownArea } from './block-area'
import { chooseBlocks, leaveChosen } from './block-keys'
import { blocksIn } from './block-tree'
import { followPointer } from './follow-pointer'

function placeCursor({ view, state }: Editor, { clientX, clientY }: PointerEvent) {
  const place = view.posAtCoords({ left: clientX, top: clientY })
  if (!place) return
  view.dispatch(state.tr.setSelection(Selection.near(state.doc.resolve(place.pos), -1)))
  view.focus()
}

export function chooseByDragging(pressed: PointerEvent, editor: Editor) {
  const { view } = editor
  const inText = pressed.target === view.dom
  if (inText) window.addEventListener('mousedown', (event) => event.preventDefault(), { capture: true, once: true })
  const box = document.createElement('div')
  box.className = 'choosing-box'
  let start = { x: 0, y: 0 }
  let chosen = ''

  followPointer(pressed, {
    press: () => {
      leaveChosen(editor)
      if (inText) placeCursor(editor, pressed)
    },
    begin: (from) => {
      start = { x: from.x - areaOfPage().left, y: from.y - areaOfPage().top }
      document.body.append(box)
    },
    move: (now) => {
      const page = areaOfPage()
      const from = { x: page.left + start.x, y: page.top + start.y }
      const top = Math.min(from.y, now.y)
      const bottom = Math.max(from.y, now.y)
      const left = Math.min(from.x, now.x)
      box.style.cssText = `top:${top}px;left:${left}px;width:${Math.abs(now.x - from.x)}px;height:${bottom - top}px`
      const touched = blocksIn(view.state.doc).filter((block) => {
        const area = ownArea(view, block)
        return area.bottom > top && area.top < bottom
      })
      const first = touched[0]?.pos
      const last = touched.at(-1)?.pos
      if (first === undefined || last === undefined) {
        if (chosen) leaveChosen(editor)
        chosen = ''
        return
      }
      if (chosen === `${first}-${last}`) return
      chosen = `${first}-${last}`
      if (now.y < from.y) chooseBlocks(editor, last, first)
      else chooseBlocks(editor, first, last)
    },
    end: () => box.remove(),
  })

  function areaOfPage() {
    return view.dom.getBoundingClientRect()
  }
}

export function startsBesideText(editor: Editor, { target, clientX, clientY, shiftKey }: PointerEvent): boolean {
  if (!(target instanceof Element) || shiftKey) return false
  if (!editor.view.dom.contains(target)) return !target.closest('button, a, input, textarea, [role="combobox"], details, nav')
  if (target !== editor.view.dom) return false
  const { doc } = editor.state
  return !blocksIn(doc).some((block) => {
    const { top, bottom, left, right } = areaOf(editor.view, block)
    return clientY >= top && clientY <= bottom && clientX >= left && clientX <= right
  })
}
