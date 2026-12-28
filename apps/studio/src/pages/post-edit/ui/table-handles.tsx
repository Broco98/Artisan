import type { Editor } from '@tiptap/core'
import type { Transaction } from '@tiptap/pm/state'
import {
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Check,
  Copy,
  Eraser,
  GripHorizontal,
  GripVertical,
  PanelLeft,
  PanelTop,
  Plus,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useMediaQuery } from '@/shared/lib/use-media-query'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/shared/ui/menu'
import { headsOf, sizeOfTable, type Axis } from '../lib/change-table'
import { dragEdge, dragLine } from '../lib/drag-table'
import { lineAreas, spotNear, tableElements, type Spot } from '../lib/table-area'
import { changeLine, growTable, pickLine, spotAtCursor, tableAt, type LineAction } from '../lib/table-lines'
import './table-handles.css'

interface Place extends Spot {
  style: CSSProperties
  columnShown: boolean
  lastRow: boolean
  lastColumn: boolean
}

const EDGES = [
  { name: 'row', axes: ['row'], tip: 'postEdit.table.addRow' },
  { name: 'column', axes: ['column'], tip: 'postEdit.table.addColumn' },
  { name: 'corner', axes: ['row', 'column'], tip: 'postEdit.table.addBoth' },
] as const satisfies { name: string; axes: Axis[]; tip: string }[]

export function TableHandles({ editor, area }: { editor: Editor; area: HTMLElement | null }) {
  const { t } = useTranslation()
  const byTouch = useMediaQuery('(hover: none)')
  const [place, setPlace] = useState<Place | null>(null)
  const [open, setOpen] = useState<Axis | null>(null)
  const layer = useRef<HTMLDivElement>(null)
  const held = useRef(false)
  const shown = useRef<Spot | null>(null)

  const show = useCallback(
    (spot: Spot | null) => {
      const table = spot && tableAt(editor, spot.table)
      const elements = table && tableElements(editor.view, spot.table)
      const page = layer.current?.offsetParent?.getBoundingClientRect()
      shown.current = elements ? spot : null
      if (!spot || !table || !elements || !page) return setPlace(null)
      const size = sizeOfTable(table)
      const row = Math.min(spot.row, size.row - 1)
      const column = Math.min(spot.column, size.column - 1)
      const rowArea = lineAreas(elements.table, 'row')[row]
      const columnArea = lineAreas(elements.table, 'column')[column]
      const { left, top, right, bottom, width, height } = elements.shown
      const middle = columnArea.left + columnArea.width / 2
      setPlace({
        table: spot.table,
        row,
        column,
        columnShown: middle > left && middle < right,
        lastRow: row === size.row - 1,
        lastColumn: column === size.column - 1 && columnArea.right <= right + 1,
        style: {
          '--left': `${left - page.left}px`,
          '--top': `${top - page.top}px`,
          '--right': `${right - page.left}px`,
          '--bottom': `${bottom - page.top}px`,
          '--width': `${width}px`,
          '--height': `${height}px`,
          '--row': `${rowArea.top + rowArea.height / 2 - page.top}px`,
          '--column': `${middle - page.left}px`,
        } as CSSProperties,
      })
    },
    [editor],
  )

  useEffect(() => {
    if (!area) return
    let frame = 0
    const move = (event: MouseEvent) => {
      if (held.current || layer.current?.contains(event.target as Node)) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!held.current && !editor.isDestroyed) show(spotNear(editor.view, event))
      })
    }
    const hide = () => {
      cancelAnimationFrame(frame)
      if (!held.current) show(null)
    }
    const redraw = () => shown.current && show(shown.current)
    area.addEventListener('mousemove', move)
    if (!byTouch) area.addEventListener('mouseleave', hide)
    area.addEventListener('scroll', redraw, true)
    window.addEventListener('resize', redraw)
    return () => {
      cancelAnimationFrame(frame)
      area.removeEventListener('mousemove', move)
      area.removeEventListener('mouseleave', hide)
      area.removeEventListener('scroll', redraw, true)
      window.removeEventListener('resize', redraw)
    }
  }, [area, byTouch, editor, show])

  useEffect(() => {
    const follow = ({ transaction }: { transaction: Transaction }) => {
      const spot = shown.current
      if (!transaction.docChanged || !spot) return
      shown.current = { ...spot, table: transaction.mapping.map(spot.table) }
      requestAnimationFrame(() => !editor.isDestroyed && show(shown.current))
    }
    editor.on('transaction', follow)
    return () => void editor.off('transaction', follow)
  }, [editor, show])

  useEffect(() => {
    if (!byTouch) return
    const followCursor = () => {
      if (!held.current && editor.view.hasFocus()) show(spotAtCursor(editor))
    }
    editor.on('selectionUpdate', followCursor)
    return () => void editor.off('selectionUpdate', followCursor)
  }, [byTouch, editor, show])

  function hold(axis: Axis | null) {
    held.current = axis !== null
    setOpen(axis)
  }

  function openMenu(axis: Axis) {
    if (!place) return
    pickLine(editor, place.table, axis, place[axis])
    hold(axis)
  }

  function press(event: PointerEvent, axis: Axis) {
    if (event.button !== 0 || !place) return
    event.preventDefault()
    held.current = true
    dragLine(event.nativeEvent, {
      editor,
      pos: place.table,
      axis,
      index: place[axis],
      press: () => openMenu(axis),
      ended: () => {
        held.current = false
        show(null)
      },
    })
  }

  function pressEdge(event: PointerEvent, axes: Axis[]) {
    if (event.button !== 0 || !place) return
    event.preventDefault()
    held.current = true
    dragEdge(event.nativeEvent, { editor, pos: place.table, axes, ended: () => (held.current = false) })
  }

  return (
    <div
      ref={layer}
      className="table-handles"
      data-shown={place !== null || undefined}
      data-last-row={place?.lastRow || undefined}
      data-last-column={place?.lastColumn || undefined}
      style={place?.style}
    >
      {(['row', 'column'] as const).map((axis) => (
        <div key={axis} className="table-grip" data-axis={axis} hidden={axis === 'column' && !place?.columnShown}>
          <button
            type="button"
            tabIndex={-1}
            aria-label={t(`postEdit.table.${axis}Menu`)}
            aria-haspopup="menu"
            aria-expanded={open === axis}
            data-tip={`${t('postEdit.dragTip')}\n${t('postEdit.menuTip')}`}
            onPointerDown={(event) => press(event, axis)}
            onClick={(event) => event.detail === 0 && openMenu(axis)}
          >
            {axis === 'row' ? <GripVertical /> : <GripHorizontal />}
          </button>
          <LineMenu editor={editor} axis={axis} spot={place} open={open === axis} onOpenChange={(next) => hold(next ? axis : null)} />
        </div>
      ))}
      {EDGES.map(({ name, axes, tip }) => (
        <button
          key={name}
          type="button"
          tabIndex={-1}
          className="table-edge"
          data-edge={name}
          aria-label={t(tip)}
          data-tip={t('postEdit.table.edgeTip')}
          onPointerDown={(event) => pressEdge(event, [...axes])}
          onClick={(event) => {
            if (event.detail > 0 || !place) return
            growTable(editor, place.table, { row: name === 'column' ? 0 : 1, column: name === 'row' ? 0 : 1 })
          }}
        >
          <Plus />
        </button>
      ))}
    </div>
  )
}

const LINE_ICONS = {
  row: { head: PanelTop, before: ArrowUpToLine, after: ArrowDownToLine },
  column: { head: PanelLeft, before: ArrowLeftToLine, after: ArrowRightToLine },
}

function LineMenu({
  editor,
  axis,
  spot,
  open,
  onOpenChange,
}: {
  editor: Editor
  axis: Axis
  spot: Spot | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const table = open && spot ? tableAt(editor, spot.table) : null
  const icons = LINE_ICONS[axis]
  const act = (action: LineAction) => () => spot && changeLine(editor, spot.table, axis, spot[axis], action)
  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger asChild>
        <span className="table-menu-place" aria-hidden tabIndex={-1} />
      </MenuTrigger>
      <MenuContent
        align="start"
        aria-label={t(`postEdit.table.${axis}Menu`)}
        aria-labelledby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          editor.view.focus()
        }}
      >
        {table && spot?.[axis] === 0 && (
          <>
            <MenuItem onSelect={act('toggleHead')}>
              <icons.head />
              {t(`postEdit.table.${axis}Head`)}
              {headsOf(table)[axis] && <Check className="ml-auto" />}
            </MenuItem>
            <MenuSeparator />
          </>
        )}
        <MenuItem onSelect={act('insertBefore')}>
          <icons.before />
          {t(`postEdit.table.${axis}Before`)}
        </MenuItem>
        <MenuItem onSelect={act('insertAfter')}>
          <icons.after />
          {t(`postEdit.table.${axis}After`)}
        </MenuItem>
        <MenuItem onSelect={act('duplicate')}>
          <Copy />
          {t('postEdit.blockMenu.duplicate')}
        </MenuItem>
        <MenuItem onSelect={act('clear')}>
          <Eraser />
          {t('postEdit.table.clear')}
          <kbd className="menu-key">Del</kbd>
        </MenuItem>
        <MenuSeparator />
        <MenuItem danger onSelect={act('delete')}>
          <Trash2 />
          {t('postEdit.blockMenu.delete')}
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}
