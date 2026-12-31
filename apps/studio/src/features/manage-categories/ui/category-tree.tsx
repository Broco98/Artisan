import { Link } from '@tanstack/react-router'
import { ChevronRight, Ellipsis, Pencil, Plus, Settings2, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CategoryTreeNode } from '@/shared/api'
import { Button } from '@/shared/ui/button'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/shared/ui/menu'
import { useCategoryDrag } from '../lib/use-category-drag'
import { findIn } from '../model/tree'
import { useCategoryEdits } from '../model/use-category-edits'
import './category-tree.css'
import { DeleteCategory } from './delete-category'
import './drag.css'
import { NameForm } from './name-form'

type Naming = { id: string } | { under: string }

export function CategoryTree({
  active,
  holding,
  editAll,
}: {
  active?: string
  holding?: string
  editAll: () => void
}) {
  const { t } = useTranslation()
  const edits = useCategoryEdits()
  const { query, roots, problemWithName } = edits
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set())
  const [naming, setNaming] = useState<Naming | null>(null)
  const [deleting, setDeleting] = useState<CategoryTreeNode | null>(null)
  const next = useRef<(() => void) | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const markedRow = useRef<HTMLAnchorElement>(null)
  const marked = active ?? holding
  const branch = findIn(roots, marked ?? null)?.parent_id ?? marked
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
      const after = new Set(before)
      if (!after.delete(id)) after.add(id)
      return after
    })
  }
  const startDrag = useCategoryDrag(edits, list, unfold)

  function menu(node: CategoryTreeNode) {
    return (
      <Menu>
        <MenuTrigger className="topic-more" aria-label={t('categories.menu', { name: node.name })}>
          <Ellipsis />
        </MenuTrigger>
        <MenuContent
          align="start"
          onCloseAutoFocus={(event) => {
            if (!next.current) return
            event.preventDefault()
            next.current()
            next.current = null
          }}
        >
          <MenuItem onSelect={() => (next.current = () => setNaming({ id: node.id }))}>
            <Pencil />
            {t('categories.rename')}
          </MenuItem>
          {node.parent_id === null && (
            <MenuItem
              onSelect={() =>
                (next.current = () => {
                  unfold(node.id)
                  setNaming({ under: node.id })
                })
              }
            >
              <Plus />
              {t('categories.addInside')}
            </MenuItem>
          )}
          <MenuItem danger onSelect={() => (next.current = () => setDeleting(node))}>
            <Trash2 />
            {t('categories.delete.button')}
          </MenuItem>
          <MenuSeparator />
          <MenuItem onSelect={() => (next.current = editAll)}>
            <Settings2 />
            {t('categories.edit')}
          </MenuItem>
        </MenuContent>
      </Menu>
    )
  }

  function row(node: CategoryTreeNode) {
    if (naming && 'id' in naming && naming.id === node.id)
      return (
        <div className="topic" data-row={node.id}>
          <NameForm
            className="naming"
            initial={node.name}
            label={t('categories.name')}
            problemWith={(name) => problemWithName(name, node.parent_id, node.id)}
            save={(name) => void edits.rename(node, name)}
            close={() => setNaming(null)}
          />
        </div>
      )
    return (
      <div className="topic" data-row={node.id}>
        <Link
          to="/posts"
          search={(now) => ({ ...now, category: node.id })}
          ref={marked === node.id ? markedRow : undefined}
          className="side-row"
          draggable={false}
          title={node.name}
          activeOptions={{ exact: true }}
          data-holds={holding === node.id || undefined}
          onPointerDown={(event) => {
            if (event.button === 0 && event.pointerType === 'mouse') startDrag(event, node)
          }}
        >
          <span className="name">{node.name}</span>
          <span className="count">{node.count}</span>
        </Link>
        {node.children.length > 0 && (
          <button
            className="topic-fold"
            aria-label={t('categories.children', { name: node.name })}
            aria-expanded={unfolded.has(node.id)}
            onClick={() => flip(node.id)}
          >
            <ChevronRight />
          </button>
        )}
        {menu(node)}
      </div>
    )
  }

  return (
    <nav aria-label={t('categories.title')}>
      <div className="tree-head">
        <h2>{t('categories.title')}</h2>
        <button className="round" aria-label={t('categories.edit')} title={t('categories.edit')} onClick={editAll}>
          <Settings2 />
        </button>
      </div>
      {query.isError && (
        <Button variant="ghost" size="sm" onClick={() => query.refetch()}>
          {t('common.reload')}
        </Button>
      )}
      {query.isSuccess && roots.length === 0 && (
        <button className="side-row tree-first" onClick={editAll}>
          <Plus />
          <span className="name">{t('categories.first')}</span>
        </button>
      )}
      <ul className="tree" ref={list}>
        {roots.map((root) => {
          const adding = naming && 'under' in naming && naming.under === root.id
          return (
            <li key={root.id}>
              {row(root)}
              {unfolded.has(root.id) && (root.children.length > 0 || adding) && (
                <ul>
                  {root.children.map((child) => (
                    <li key={child.id}>{row(child)}</li>
                  ))}
                  {adding && (
                    <li>
                      <NameForm
                        className="naming"
                        label={t('categories.childName')}
                        problemWith={(name) => problemWithName(name, root.id)}
                        save={(name) => void edits.add(name, root.id)}
                        close={() => setNaming(null)}
                      />
                    </li>
                  )}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
      <DeleteCategory node={deleting} remove={(node) => void edits.remove(node)} close={() => setDeleting(null)} />
    </nav>
  )
}
