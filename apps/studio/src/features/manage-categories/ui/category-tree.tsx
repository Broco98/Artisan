import { useTranslation } from 'react-i18next'
import { useState, type DragEvent } from 'react'
import { ChevronRight, Ellipsis, Folder, FolderOpen, Plus, Trash2 } from 'lucide-react'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import type { CategoryTreeNode } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { useCategories, type Destination } from '../model/use-categories'

type Edit = { node?: CategoryTreeNode; parent: string | null }
type DropIndicator = { rowId: string | null; edge: 'inside' | 'before' | 'after' }

export function CategoryTree({ active, select }: { active?: string; select: (id?: string) => void }) {
  const { t } = useTranslation()
  const categories = useCategories()
  const { query, mutation, roots, rows, siblings, move, canMove } = categories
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
        const lastRow = node.children.at(-1) ?? node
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
    if (drag && to) move(drag, to)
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
      open(null)
    } catch {
      return
    }
  }
  async function remove(node: CategoryTreeNode) {
    if (!window.confirm(t('categories.confirmDelete', { name: node.name }))) return
    try {
      await categories.remove(node.id)
      if (node.id === active) select()
      open(null)
    } catch {
      return
    }
  }
  const node = edit?.node
  return (
    <nav className="booklist" aria-label={t('categories.title')}>
      <div className="sectionTitle">
        {t('categories.title')}
        <button aria-label={t('categories.add')} onClick={() => open({ parent: null })}>
          <Plus />
        </button>
      </div>
      {query.isError && <button onClick={() => query.refetch()}>{t('common.reload')}</button>}
      {rows.map(({ category: c }) => (
        <div
          key={c.id}
          draggable={!mutation.isPending}
          className={'groupHead ' + (c.parent_id ? 'subtopic ' : '') + (target?.rowId === c.id ? target.edge : '')}
          onDragStart={(e) => {
            e.dataTransfer.setData('text/plain', c.id)
            e.dataTransfer.effectAllowed = 'move'
            setDrag(c)
          }}
          onDragEnd={end}
          onDragOver={(e) => destination(e, c)}
          onDrop={(e) => drop(e, c)}
        >
          <button className={'nav ' + (active === c.id ? 'active' : '')} onClick={() => select(c.id)}>
            {c.parent_id ? <ChevronRight /> : c.children.length ? <FolderOpen /> : <Folder />}
            <span>{c.name}</span>
            <small>{c.count}</small>
          </button>
          <button
            className="icon"
            aria-label={t('categories.settings', { name: c.name })}
            onClick={() => open({ node: c, parent: c.parent_id })}
          >
            <Ellipsis />
          </button>
        </div>
      ))}
      {drag && (
        <div
          className={'rootDrop ' + (target?.rowId === null ? 'inside' : '')}
          onDragOver={(e) => destination(e)}
          onDrop={(e) => drop(e)}
        >
          {t('categories.moveToRoot')}
        </div>
      )}
      {mutation.isError && !edit && <p role="alert">{errorMessage(mutation.error)}</p>}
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
            <label>
              {t('categories.name')}
              <input
                key={node?.id ?? 'new'}
                name="name"
                autoFocus
                required
                defaultValue={node?.name}
                placeholder={t('categories.placeholder')}
              />
            </label>
            {node && (
              <div className="categoryActions">
                {!node.parent_id && (
                  <button type="button" onClick={() => open({ parent: node.id })}>
                    <Plus />
                    {t('categories.addSubcategory')}
                  </button>
                )}
                <label>
                  {t('categories.parent')}
                  <select
                    disabled={!!node.children.length || mutation.isPending}
                    value={node.parent_id ?? ''}
                    onChange={(e) => {
                      const parentId = e.target.value || null
                      move(node, { parentId, position: siblings(parentId).length })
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
                  </select>
                </label>
                <div className="row">
                  {[-1, 1].map((delta) => {
                    const group = siblings(node.parent_id)
                    const position = group.findIndex((c) => c.id === node.id) + delta
                    return (
                      <button
                        key={delta}
                        type="button"
                        disabled={mutation.isPending || position < 0 || position >= group.length}
                        onClick={() => {
                          move(node, { parentId: node.parent_id, position })
                          setEdit(null)
                        }}
                      >
                        {delta < 0 ? t('categories.moveUp') : t('categories.moveDown')}
                      </button>
                    )
                  })}
                </div>
                {(node.published > 0 || node.children.length > 0) && <small>{t('categories.inUse')}</small>}
              </div>
            )}
            {mutation.isError && <p role="alert">{errorMessage(mutation.error)}</p>}
            <div className="row end">
              {node && (
                <button
                  type="button"
                  disabled={!!(node.children.length || node.published || mutation.isPending)}
                  onClick={() => remove(node)}
                >
                  <Trash2 />
                  {t('common.remove')}
                </button>
              )}
              <button type="button" onClick={() => open(null)}>
                {t('categories.cancel')}
              </button>
              <button className="primary" disabled={mutation.isPending}>
                {node ? t('categories.save') : t('common.add')}
              </button>
            </div>
          </form>
        </StudioDialog>
      )}
    </nav>
  )
}
