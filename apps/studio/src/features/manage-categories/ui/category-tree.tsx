import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { ChevronRight, Ellipsis, Plus } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { SelectBox } from '@/shared/ui/select-box'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import type { CategoryTreeNode } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { useCategories, type Destination } from '../model/use-categories'
import './category-tree.css'

type Edit = { node?: CategoryTreeNode; parent: string | null }
type DropIndicator = { rowId: string | null; edge: 'inside' | 'before' | 'after' }

export function CategoryTree({ active, holding }: { active?: string; holding?: string }) {
  const { t } = useTranslation()
  const categories = useCategories()
  const { query, mutation, roots, find, siblings, move, canMove } = categories
  const navigate = useNavigate()
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set())
  const marked = active ?? holding
  const branch = find(marked ?? null)?.category.parent_id ?? marked
  const markedRow = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    if (branch) unfold(branch)
  }, [branch])
  useEffect(() => {
    markedRow.current?.scrollIntoView({ block: 'nearest' })
  }, [marked, query.isSuccess])
  function unfold(id: string) {
    setUnfolded((before) => new Set(before).add(id))
  }
  function flip(id: string) {
    setUnfolded((before) => {
      const next = new Set(before)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }
  const [edit, setEdit] = useState<Edit | null>(null)
  const [drag, setDrag] = useState<CategoryTreeNode | null>(null)
  const [target, setTarget] = useState<DropIndicator>()
  function end() {
    setDrag(null)
    setTarget(undefined)
  }
  function open(form: Edit | null) {
    mutation.reset()
    setEdit(form)
  }
  function destination(event: DragEvent<HTMLElement>, node?: CategoryTreeNode): Destination | null {
    if (!drag || drag.id === node?.id) {
      setTarget(undefined)
      return null
    }
    let parentId = node?.parent_id ?? null
    let position = roots.length
    let indicator: DropIndicator = { rowId: null, edge: 'inside' }
    if (node) {
      const rect = event.currentTarget.getBoundingClientRect()
      const ratio = (event.clientY - rect.top) / rect.height
      if (!node.parent_id && ratio > 0.25 && ratio < 0.75) {
        parentId = node.id
        position = node.children.length
        indicator = { rowId: node.id, edge: 'inside' }
      } else {
        const after = ratio >= 0.5
        position =
          siblings(parentId)
            .filter((c) => c.id !== drag.id)
            .findIndex((c) => c.id === node.id) + Number(after)
        const lastRow = (unfolded.has(node.id) && node.children.at(-1)) || node
        indicator = after ? { rowId: lastRow.id, edge: 'after' } : { rowId: node.id, edge: 'before' }
      }
    }
    if (!canMove(drag, parentId)) {
      setTarget(undefined)
      return null
    }
    event.preventDefault()
    setTarget(indicator)
    return { parentId, position }
  }
  function drop(event: DragEvent<HTMLElement>, node?: CategoryTreeNode) {
    const to = destination(event, node)
    if (drag && to) {
      move(drag, to)
      if (to.parentId) unfold(to.parentId)
    }
    end()
  }
  async function submit(form: FormData) {
    if (!edit) return
    const name = String(form.get('name')).trim()
    if (!name) return
    if (edit.node?.published && edit.node.name !== name && !window.confirm(t('categories.confirmRename'))) return
    try {
      if (edit.node) await categories.rename(edit.node.id, name)
      else await categories.create(name, edit.parent)
      if (edit.parent) unfold(edit.parent)
      open(null)
    } catch {
      return
    }
  }
  async function remove(node: CategoryTreeNode) {
    if (!window.confirm(t('categories.confirmDelete', { name: node.name }))) return
    try {
      await categories.remove(node.id)
      if (node.id === active) await navigate({ to: '/posts', search: (now) => ({ ...now, category: undefined }) })
      open(null)
    } catch {
      return
    }
  }
  const node = edit?.node
  function row(c: CategoryTreeNode) {
    return (
      <div
        data-category={c.name}
        draggable={!mutation.isPending}
        className={'topic ' + (target?.rowId === c.id ? target.edge : '')}
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', c.id)
          e.dataTransfer.effectAllowed = 'move'
          setDrag(c)
        }}
        onDragEnd={end}
        onDragOver={(e) => destination(e, c)}
        onDrop={(e) => drop(e, c)}
      >
        <Link
          to="/posts"
          search={(now) => ({ ...now, category: c.id })}
          ref={marked === c.id ? markedRow : undefined}
          className="side-row"
          draggable={false}
          title={c.name}
          activeOptions={{ exact: true }}
          data-holds={holding === c.id || undefined}
        >
          <span className="name">{c.name}</span>
          <span className="count">{c.count}</span>
        </Link>
        <button
          className="topic-more"
          aria-label={t('categories.settings', { name: c.name })}
          onClick={() => open({ node: c, parent: c.parent_id })}
        >
          <Ellipsis />
        </button>
        {c.children.length > 0 && (
          <button
            className="topic-fold"
            aria-label={t('categories.children', { name: c.name })}
            aria-expanded={unfolded.has(c.id)}
            onClick={() => flip(c.id)}
          >
            <ChevronRight />
          </button>
        )}
      </div>
    )
  }
  return (
    <nav aria-label={t('categories.title')}>
      <div className="tree-head">
        <h2>{t('categories.title')}</h2>
        <button className="round" aria-label={t('categories.add')} onClick={() => open({ parent: null })}>
          <Plus />
        </button>
      </div>
      {query.isError && (
        <Button variant="ghost" size="sm" onClick={() => query.refetch()}>
          {t('common.reload')}
        </Button>
      )}
      <ul className="tree">
        {roots.map((root) => (
          <li key={root.id}>
            {row(root)}
            {unfolded.has(root.id) && root.children.length > 0 && (
              <ul>
                {root.children.map((child) => (
                  <li key={child.id}>{row(child)}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {drag && (
        <div
          className={'root-drop ' + (target?.rowId === null ? 'inside' : '')}
          onDragOver={(e) => destination(e)}
          onDrop={(e) => drop(e)}
        >
          {t('categories.moveToRoot')}
        </div>
      )}
      {mutation.isError && !edit && (
        <p role="alert" className="tree-problem">
          {errorMessage(mutation.error)}
        </p>
      )}
      {edit && (
        <StudioDialog
          title={node ? t('categories.manage') : edit.parent ? t('categories.addSubcategory') : t('categories.add')}
          close={() => open(null)}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void submit(new FormData(event.currentTarget))
            }}
          >
            <label className="field">
              <span className="field-name">{t('categories.name')}</span>
              <Input
                key={node?.id ?? 'new'}
                name="name"
                autoFocus
                required
                defaultValue={node?.name}
                placeholder={t('categories.placeholder')}
              />
            </label>
            {node && (
              <>
                <label className="field">
                  <span className="field-name">{t('categories.parent')}</span>
                  <SelectBox
                    disabled={!!node.children.length || mutation.isPending}
                    value={node.parent_id ?? ''}
                    onChange={(e) => {
                      const parentId = e.target.value || null
                      move(node, { parentId, position: siblings(parentId).length })
                      if (parentId) unfold(parentId)
                      setEdit(null)
                    }}
                  >
                    <option value="" disabled={!canMove(node, null)}>
                      {t('categories.root')}
                    </option>
                    {roots
                      .filter((c) => c.id !== node.id)
                      .map((c) => (
                        <option key={c.id} value={c.id} disabled={!canMove(node, c.id)}>
                          {c.name}
                        </option>
                      ))}
                  </SelectBox>
                </label>
                <div className="mt-3 -ml-3 flex flex-wrap">
                  {!node.parent_id && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => open({ parent: node.id })}>
                      <Plus />
                      {t('categories.addSubcategory')}
                    </Button>
                  )}
                  {[-1, 1].map((delta) => {
                    const group = siblings(node.parent_id)
                    const position = group.findIndex((c) => c.id === node.id) + delta
                    return (
                      <Button
                        key={delta}
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={mutation.isPending || position < 0 || position >= group.length}
                        onClick={() => {
                          move(node, { parentId: node.parent_id, position })
                          setEdit(null)
                        }}
                      >
                        {delta < 0 ? t('categories.moveUp') : t('categories.moveDown')}
                      </Button>
                    )
                  })}
                </div>
                {(node.published > 0 || node.children.length > 0) && (
                  <p className="window-note">{t('categories.inUse')}</p>
                )}
              </>
            )}
            {mutation.isError && (
              <p role="alert" className="window-note">
                {errorMessage(mutation.error)}
              </p>
            )}
            <div className="window-foot">
              {node && (
                <Button
                  type="button"
                  variant="ghost-destructive"
                  size="sm"
                  className="apart disabled:bg-transparent"
                  disabled={!!(node.children.length || node.published || mutation.isPending)}
                  onClick={() => remove(node)}
                >
                  {t('common.remove')}
                </Button>
              )}
              <Button type="button" variant="ghost" onClick={() => open(null)}>
                {t('categories.cancel')}
              </Button>
              <Button disabled={mutation.isPending}>{node ? t('categories.save') : t('common.add')}</Button>
            </div>
          </form>
        </StudioDialog>
      )}
    </nav>
  )
}
