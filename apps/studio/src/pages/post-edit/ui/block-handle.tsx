import type { Editor } from '@tiptap/core'
import type { Transaction } from '@tiptap/pm/state'
import { GripVertical, Plus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useMediaQuery } from '@/shared/lib/use-media-query'
import { blockBeside, elementOf, leftEdge } from '../lib/block-area'
import { chooseBlocks, chosenBlocks, leaveChosen } from '../lib/block-keys'
import { BlockSelection } from '../lib/block-selection'
import { blockAt } from '../lib/block-tree'
import { chooseByDragging, startsBesideText } from '../lib/choose-by-dragging'
import { dragBlocks } from '../lib/drag-blocks'
import { firstLineOf } from '../lib/first-line'
import { BlockActions } from './block-actions'
import './block-handle.css'
import { writeBeside } from './blocks'

interface Place {
  pos: number
  top: number
  left: number
}

const isApple = /Mac|iP(hone|ad|od)/.test(navigator.platform)
const OPTION = isApple ? '⌥' : 'Alt+'

export function BlockHandle({ editor, area }: { editor: Editor; area: HTMLElement | null }) {
  const { t } = useTranslation()
  const byTouch = useMediaQuery('(hover: none)')
  const [place, setPlace] = useState<Place | null>(null)
  const [open, setOpen] = useState(false)
  const handle = useRef<HTMLDivElement>(null)
  const held = useRef(false)
  const shown = useRef<number | null>(null)

  const show = useCallback(
    (pos: number | null) => {
      const block = pos === null ? null : blockAt(editor.state.doc, pos)
      const element = block && elementOf(editor.view, block.pos)
      const page = handle.current?.offsetParent?.getBoundingClientRect()
      shown.current = element ? pos : null
      if (!block || !element || !page) return setPlace(null)
      const { top, height } = firstLineOf(element)
      const next = { pos: block.pos, top: top + height / 2 - page.top, left: leftEdge(editor.view, block) - page.left }
      setPlace((now) => (now && now.pos === next.pos && now.top === next.top && now.left === next.left ? now : next))
    },
    [editor],
  )

  useEffect(() => {
    if (!area) return
    let frame = 0
    let last = ''
    const move = (event: MouseEvent) => {
      const spot = `${event.clientX},${event.clientY}`
      if (held.current || spot === last || handle.current?.contains(event.target as Node)) return
      last = spot
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!held.current && !editor.isDestroyed) show(blockBeside(editor.view, event.clientY)?.pos ?? null)
      })
    }
    const hide = () => {
      cancelAnimationFrame(frame)
      if (!held.current) show(null)
    }
    const press = (event: globalThis.PointerEvent) => {
      const { target } = event
      if (!(target instanceof Element) || target.closest('.block-grip, [role="menu"]')) return
      const byMouse = event.button === 0 && event.pointerType === 'mouse'
      if (byMouse && area.contains(target) && (target.closest('.block-handle') || startsBesideText(editor, event)))
        return chooseByDragging(event, editor)
      const { selection } = editor.state
      if (!(selection instanceof BlockSelection)) return
      const touched = editor.view.dom.contains(target) ? blockBeside(editor.view, event.clientY) : null
      if (touched && event.shiftKey) {
        event.preventDefault()
        window.addEventListener('mousedown', (pressed) => pressed.preventDefault(), { capture: true, once: true })
        return chooseBlocks(editor, selection.anchorBlock, touched.pos)
      }
      leaveChosen(editor)
    }
    area.addEventListener('mousemove', move)
    if (!byTouch) area.addEventListener('mouseleave', hide)
    document.addEventListener('pointerdown', press, true)
    return () => {
      cancelAnimationFrame(frame)
      area.removeEventListener('mousemove', move)
      area.removeEventListener('mouseleave', hide)
      document.removeEventListener('pointerdown', press, true)
    }
  }, [area, byTouch, editor, show])

  useEffect(() => {
    const follow = ({ transaction }: { transaction: Transaction }) => {
      if (!transaction.docChanged || shown.current === null) return
      shown.current = transaction.mapping.map(shown.current)
      requestAnimationFrame(() => !editor.isDestroyed && show(shown.current))
    }
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === '/' && (event.metaKey || event.ctrlKey)) {
        const [block] = chosenBlocks(editor)
        if (!block) return
        event.preventDefault()
        if (!(editor.state.selection instanceof BlockSelection)) chooseBlocks(editor, block.pos)
        show(block.pos)
        held.current = true
        setOpen(true)
      } else if (!held.current && !event.metaKey && !event.ctrlKey && !event.altKey) show(null)
    }
    const { dom } = editor.view
    editor.on('transaction', follow)
    dom.addEventListener('keydown', keyDown)
    return () => {
      editor.off('transaction', follow)
      dom.removeEventListener('keydown', keyDown)
    }
  }, [editor, show])

  function hold(next: boolean) {
    held.current = next
    setOpen(next)
  }

  function press(event: PointerEvent) {
    if (event.button !== 0 || !place) return
    event.preventDefault()
    const { pos } = place
    held.current = true
    dragBlocks(event.nativeEvent, {
      editor,
      pos,
      press: () => {
        const { selection } = editor.state
        if (event.shiftKey && selection instanceof BlockSelection) chooseBlocks(editor, selection.anchorBlock, pos)
        else if (!(selection instanceof BlockSelection) || pos < selection.from || pos >= selection.to) chooseBlocks(editor, pos)
        hold(true)
      },
      ended: () => {
        held.current = false
        show(null)
      },
    })
  }

  return (
    <div
      ref={handle}
      className="block-handle"
      data-shown={place !== null || undefined}
      style={place ? { top: place.top, left: place.left } : undefined}
    >
      <button
        type="button"
        tabIndex={-1}
        className="block-add"
        aria-label={t('postEdit.addBelow')}
        data-tip={`${t('postEdit.addBelowTip')}\n${t('postEdit.addAboveTip', { option: OPTION })}`}
        onClick={(event) => place && writeBeside(editor, place.pos, event.altKey)}
      >
        <Plus />
      </button>
      <button
        type="button"
        tabIndex={-1}
        className="block-grip"
        aria-label={t('postEdit.blockMenu.label')}
        aria-haspopup="menu"
        aria-expanded={open}
        data-tip={`${t('postEdit.dragTip')}\n${t('postEdit.menuTip')}`}
        onPointerDown={press}
        onClick={(event) => {
          if (event.detail > 0 || !place) return
          chooseBlocks(editor, place.pos)
          hold(true)
        }}
      >
        <GripVertical />
      </button>
      <BlockActions editor={editor} open={open} onOpenChange={hold} />
    </div>
  )
}
