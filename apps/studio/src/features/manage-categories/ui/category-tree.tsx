import { useState, type DragEvent } from 'react'
import { ChevronRight, Ellipsis, Folder, FolderOpen, Plus, Trash2 } from 'lucide-react'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import type { CategoryTreeNode } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { useCategories, type Destination } from '../model/use-categories'

type Edit = { node?: CategoryTreeNode; parent: string | null }

export function CategoryTree({ active, select }: { active?: string; select: (id?: string) => void }) {
  const categories = useCategories()
  const { query, mutation, roots, rows, siblings, move, canMove } = categories
  const [edit, setEdit] = useState<Edit | null>(null)
  const [drag, setDrag] = useState<CategoryTreeNode | null>(null)
  const [target, setTarget] = useState<string>()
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
    let indicator = 'root'
    if (node) {
      const rect = event.currentTarget.getBoundingClientRect()
      const ratio = (event.clientY - rect.top) / rect.height
      if (!node.parent_id && ratio > 0.25 && ratio < 0.75) {
        parentId = node.id
        position = node.children.length
        indicator = node.id + ' inside'
      } else {
        const after = ratio >= 0.5
        position =
          siblings(parentId)
            .filter((c) => c.id !== drag.id)
            .findIndex((c) => c.id === node.id) + Number(after)
        indicator = node.id + (after ? ' after' : ' before')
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
    if (
      edit.node?.published &&
      edit.node.name !== name &&
      !window.confirm('공개 글의 경로에도 새 이름이 바로 적용됩니다. 변경할까요?')
    )
      return
    try {
      if (edit.node) await categories.rename(edit.node.id, name)
      else await categories.create(name, edit.parent)
      open(null)
    } catch {
      return
    }
  }
  async function remove(node: CategoryTreeNode) {
    if (!window.confirm(node.name + ' 카테고리를 삭제할까요? 남은 개인 글은 미분류로 이동합니다.')) return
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
    <nav className="booklist" aria-label="카테고리">
      <div className="sectionTitle">
        카테고리
        <button aria-label="카테고리 추가" onClick={() => open({ parent: null })}>
          <Plus />
        </button>
      </div>
      {query.isError && <button onClick={() => query.refetch()}>다시 불러오기</button>}
      {rows.map(({ category: c }) => (
        <div
          key={c.id}
          draggable={!mutation.isPending}
          className={
            'groupHead ' + (c.parent_id ? 'subtopic ' : '') + (target?.startsWith(c.id) ? target.split(' ')[1] : '')
          }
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
          <button className="icon" aria-label={c.name + ' 설정'} onClick={() => open({ node: c, parent: c.parent_id })}>
            <Ellipsis />
          </button>
        </div>
      ))}
      {drag && (
        <div
          className={'rootDrop ' + (target === 'root' ? 'inside' : '')}
          onDragOver={(e) => destination(e)}
          onDrop={(e) => drop(e)}
        >
          최상위로 이동
        </div>
      )}
      {mutation.isError && !edit && <p role="alert">{errorMessage(mutation.error)}</p>}
      {edit && (
        <StudioDialog
          title={node ? '카테고리 관리' : edit.parent ? '하위 카테고리 추가' : '카테고리 추가'}
          close={() => open(null)}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void submit(new FormData(event.currentTarget))
            }}
          >
            <label>
              카테고리 이름
              <input
                key={node?.id ?? 'new'}
                name="name"
                autoFocus
                required
                defaultValue={node?.name}
                placeholder="예를 들어 개발, 공부, 에세이"
              />
            </label>
            {node && (
              <div className="categoryActions">
                {!node.parent_id && (
                  <button type="button" onClick={() => open({ parent: node.id })}>
                    <Plus />
                    하위 카테고리 추가
                  </button>
                )}
                <label>
                  상위 카테고리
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
                      최상위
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
                        {delta < 0 ? '위로 이동' : '아래로 이동'}
                      </button>
                    )
                  })}
                </div>
                {(node.published > 0 || node.children.length > 0) && (
                  <small>공개 글이나 하위 카테고리가 있으면 삭제할 수 없어요.</small>
                )}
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
                  삭제
                </button>
              )}
              <button type="button" onClick={() => open(null)}>
                취소
              </button>
              <button className="primary" disabled={mutation.isPending}>
                {node ? '저장' : '추가'}
              </button>
            </div>
          </form>
        </StudioDialog>
      )}
    </nav>
  )
}
