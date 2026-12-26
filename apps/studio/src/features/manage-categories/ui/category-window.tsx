import { ChevronRight, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { CategoryTreeNode } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import { NoticePlace } from '@/shared/ui/notice'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import { useCategoryDrag } from '../lib/use-category-drag'
import { cleanName, isNudge, nudged } from '../model/tree'
import { useCategoryEdits } from '../model/use-category-edits'
import './category-window.css'
import { DeleteCategory } from './delete-category'
import './drag.css'
import { NameForm } from './name-form'

const FOLD_FROM = 24

type Naming = { id: string } | { under: string }

export function CategoryWindow({ close }: { close: () => void }) {
  const { t } = useTranslation()
  const edits = useCategoryEdits()
  const { query, roots, takenWords, treeNow } = edits
  const [folded, setFolded] = useState<ReadonlySet<string>>(
    () => new Set(roots.length > FOLD_FROM ? roots.map(({ id }) => id) : []),
  )
  const [naming, setNaming] = useState<Naming | null>(null)
  const [deleting, setDeleting] = useState<CategoryTreeNode | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const gripAfterMove = useRef<string | null>(null)
  const newName = useRef<HTMLInputElement>(null)
  const help = useId()
  const startsEmpty = useRef(roots.length === 0)
  function unfold(id: string) {
    setFolded((before) => new Set([...before].filter((each) => each !== id)))
  }
  function flip(id: string) {
    setFolded((before) => {
      const after = new Set(before)
      if (!after.delete(id)) after.add(id)
      return after
    })
  }
  useEffect(() => {
    if (!gripAfterMove.current) return
    const grip = list.current?.querySelector<HTMLElement>(`[data-grip="${gripAfterMove.current}"]`)
    gripAfterMove.current = null
    grip?.focus({ preventScroll: true })
    grip?.scrollIntoView({ block: 'nearest' })
  }, [query.data])
  const startDrag = useCategoryDrag(edits, list, unfold)

  function stopNaming(focus: string | null) {
    flushSync(() => setNaming(null))
    if (focus) list.current?.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true })
  }

  function nudge(id: string, key: string) {
    const node = edits.rows.find(({ category }) => category.id === id)?.category
    const goal = node && isNudge(key) && nudged(treeNow(), node, key)
    if (!goal) return
    if (!edits.refusal(id, goal.parentId)) {
      if (goal.parentId) unfold(goal.parentId)
      gripAfterMove.current = id
    }
    edits.move(id, goal)
  }

  function row(node: CategoryTreeNode) {
    const { id, name } = node
    const renaming = naming && 'id' in naming && naming.id === id
    return (
      <div className="edit-row" data-row={id}>
        <button
          type="button"
          className="grip"
          data-grip={id}
          aria-label={t('categories.grip', { name })}
          aria-describedby={help}
          onPointerDown={(event) => {
            if (event.button === 0) startDrag(event, node)
          }}
          onKeyDown={(event) => {
            if (!isNudge(event.key)) return
            event.preventDefault()
            nudge(id, event.key)
          }}
        >
          <GripVertical />
        </button>
        <span className="turn-slot">
          {node.children.length > 0 && (
            <button
              type="button"
              aria-label={t('categories.children', { name })}
              aria-expanded={!folded.has(id)}
              onClick={() => flip(id)}
            >
              <ChevronRight />
            </button>
          )}
        </span>
        {renaming ? (
          <NameForm
            className="edit-form"
            buttons
            initial={name}
            label={t('categories.name')}
            taken={(typed) => takenWords(typed, node.parent_id, id)}
            save={(typed) => void edits.rename(node, typed)}
            close={(back) => stopNaming(back ? `[data-rename="${id}"]` : null)}
          />
        ) : (
          <>
            <span className="name" title={name}>
              {name}
            </span>
            <span className="tally">{t('categories.tally', { count: node.count })}</span>
            <span className="edit-actions">
              {node.parent_id === null && (
                <button
                  type="button"
                  className="round"
                  data-add={id}
                  aria-label={t('categories.addInsideOf', { name })}
                  title={t('categories.addInside')}
                  onClick={() => {
                    unfold(id)
                    setNaming({ under: id })
                  }}
                >
                  <Plus />
                </button>
              )}
              <button
                type="button"
                className="round"
                data-rename={id}
                aria-label={t('categories.renameOf', { name })}
                title={t('categories.rename')}
                onClick={() => setNaming({ id })}
              >
                <Pencil />
              </button>
              <button
                type="button"
                className="round"
                aria-label={t('categories.deleteOf', { name })}
                title={t('categories.delete.button')}
                onClick={() => setDeleting(node)}
              >
                <Trash2 />
              </button>
            </span>
          </>
        )}
      </div>
    )
  }

  return (
    <StudioDialog
      title={t('categories.edit')}
      close={close}
      className="categories"
      startAt={startsEmpty.current ? newName : undefined}
      keepOpenOnEscape={(target) => target.closest('.edit-form') !== null}
    >
      <p id={help} className="sr-only">
        {t('categories.gripHelp')}
      </p>
      <div className="edit-scroll" data-drag-scroll="">
        {query.isError && (
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            {t('common.reload')}
          </Button>
        )}
        {query.isSuccess && roots.length === 0 && <p className="edit-none">{t('categories.none')}</p>}
        <ul className="edit-list" ref={list}>
          {roots.map((root) => {
            const adding = naming && 'under' in naming && naming.under === root.id
            return (
              <li key={root.id}>
                {row(root)}
                {!folded.has(root.id) && (root.children.length > 0 || adding) && (
                  <ul>
                    {root.children.map((child) => (
                      <li key={child.id}>{row(child)}</li>
                    ))}
                    {adding && (
                      <li className="edit-row">
                        <NameForm
                          className="edit-form"
                          buttons
                          label={t('categories.childName')}
                          taken={(name) => takenWords(name, root.id)}
                          save={(name) => void edits.add(name, root.id)}
                          close={(back) => stopNaming(back ? `[data-add="${root.id}"]` : null)}
                        />
                      </li>
                    )}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      </div>
      <AddLine
        input={newName}
        taken={(name) => takenWords(name, null)}
        add={async (name) => {
          await edits.add(name, null)
          requestAnimationFrame(() => list.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }))
        }}
      />
      <NoticePlace />
      <DeleteCategory node={deleting} remove={(node) => void edits.remove(node)} close={() => setDeleting(null)} />
    </StudioDialog>
  )
}

function AddLine({
  input,
  taken,
  add,
}: {
  input: RefObject<HTMLInputElement | null>
  taken: (name: string) => string | null
  add: (name: string) => Promise<void>
}) {
  const { t } = useTranslation()
  const [problem, setProblem] = useState<string | null>(null)
  function submit(event: FormEvent) {
    event.preventDefault()
    const field = input.current
    const name = cleanName(field?.value ?? '')
    if (!field || !name) return
    const wrong = taken(name)
    setProblem(wrong)
    if (wrong) return
    field.value = ''
    void add(name)
  }
  return (
    <form className="add-line" onSubmit={submit}>
      <Plus />
      <input
        ref={input}
        name="name"
        maxLength={40}
        autoComplete="off"
        aria-label={t('categories.newLabel')}
        aria-invalid={problem !== null || undefined}
        placeholder={t('categories.new')}
      />
      <Button variant="secondary" size="sm">
        {t('common.add')}
      </Button>
      {problem && <p role="alert">{problem}</p>}
    </form>
  )
}
