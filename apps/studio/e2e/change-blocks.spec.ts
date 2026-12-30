import { expect, test } from '@playwright/test'
import { getSchema } from '@tiptap/core'
import { Blockquote } from '@tiptap/extension-blockquote'
import { ListItem } from '@tiptap/extension-list'
import type { Node } from '@tiptap/pm/model'
import { EditorState } from '@tiptap/pm/state'
import StarterKit from '@tiptap/starter-kit'
import { BlockSelection } from '../src/pages/post-edit/lib/block-selection.ts'
import { blocksIn, canHoldBlocks, endOf, firstLineIn, isList, type PlacedBlock } from '../src/pages/post-edit/lib/block-tree.ts'
import {
  copyBlocks,
  dropLonelyParents,
  holdsText,
  holdsWords,
  indentBlocks,
  joinLines,
  joinWithAbove,
  moveBlocks,
  moveInside,
  outdentBlocks,
  placeAbove,
  placeBelow,
  turnBlocks,
  type BlockSpan,
  type TextBlockId,
} from '../src/pages/post-edit/lib/change-blocks.ts'
import { FIRST_LINE_AND_BLOCKS, Nested } from '../src/pages/post-edit/lib/nested.ts'
import { Callout } from '../src/pages/post-edit/ui/callout.ts'
import type { Doc } from './studio.ts'

const TIMES = 6000
const JOINS = 3000
const KINDS: TextBlockId[] = ['paragraph', 'heading1', 'bulletList', 'orderedList', 'blockquote', 'callout', 'codeBlock']

const schema = getSchema([
  StarterKit.configure({ listItem: false, blockquote: false }),
  ListItem.extend({ content: FIRST_LINE_AND_BLOCKS }),
  Blockquote.extend({ content: FIRST_LINE_AND_BLOCKS }),
  Callout,
  Nested,
])

let seed = 1
let words = 0
function dice(sides: number): number {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff
  return seed % sides
}

const line = (): Doc => ({ type: 'paragraph', content: [{ type: 'text', text: `글${words++}.` }] })
const someInside = (depth: number, most: number): Doc[] => (depth > 2 ? [] : Array.from({ length: dice(most) }, () => shape(depth + 1)))
const item = (depth: number): Doc => ({ type: 'listItem', content: [line(), ...someInside(depth, 2)] })
const list = (depth: number): Doc => ({
  type: dice(2) ? 'bulletList' : 'orderedList',
  content: Array.from({ length: 1 + dice(3) }, () => item(depth)),
})
const SHAPES: ((depth: number) => Doc)[] = [
  line,
  line,
  list,
  list,
  () => ({ type: 'heading', attrs: { level: 1 + dice(3) }, content: line().content }),
  (depth) => ({ type: 'blockquote', content: [line(), ...someInside(depth, 3)] }),
  (depth) => ({ type: 'callout', content: [line(), ...someInside(depth, 3)] }),
  (depth) => ({ type: 'nested', content: [line(), depth > 2 ? line() : shape(depth + 1), ...someInside(depth, 2)] }),
  () => ({ type: 'codeBlock', content: line().content }),
  () => ({ type: 'horizontalRule' }),
]
const shape = (depth: number): Doc => SHAPES[dice(SHAPES.length)](depth)

function anyDoc(): Node {
  words = 0
  return schema.nodeFromJSON({ type: 'doc', content: Array.from({ length: 1 + dice(5) }, () => shape(0)) })
}

const wordsInOrder = (doc: Node): string[] => doc.textBetween(0, doc.content.size, '|').match(/글\d+\./g) ?? []
const wordsIn = (doc: Node): string[] => wordsInOrder(doc).sort()

function hasTouchingLists(doc: Node): boolean {
  let touching = false
  doc.descendants((node, _pos, parent, index) => {
    const next = parent?.maybeChild(index + 1)
    if (next && isList(node) && next.type === node.type) touching = true
  })
  return touching
}

function anyChoice(doc: Node): BlockSelection {
  const all = blocksIn(doc)
  const first = dice(all.length)
  const last = Math.min(all.length - 1, first + dice(3))
  return BlockSelection.create(doc, all[first].pos, all[last].pos) as BlockSelection
}

function lineBefore(doc: Node, pos: number): PlacedBlock | null {
  let before: PlacedBlock | null = null
  doc.nodesBetween(0, pos, (node, at) => {
    if (node.isTextblock && at + node.nodeSize <= pos) before = { pos: at, node }
  })
  return before
}

function anyGoal(doc: Node): number {
  const all = blocksIn(doc)
  const near = all[dice(all.length)]
  return dice(2) ? near.pos : endOf(near)
}

test('어떤 블록을 고르고 옮기고 바꾸고 지워도 문서가 깨지거나 다른 글자가 사라지지 않는다', () => {
  for (let time = 0; time < TIMES; time += 1) {
    const doc = anyDoc()
    const choice = anyChoice(doc)
    const { from, to, blocks } = choice
    const { tr } = EditorState.create({ doc, selection: choice })
    const act = (['move', 'copy', 'turn', 'delete', 'up', 'down', 'inside', 'indent', 'outdent', 'join'] as const)[time % 10]
    const story = () => `${act} ${from}-${to}\n${doc}\n${tr.doc}`
    const before = wordsIn(doc)
    const taken = wordsIn(doc.cut(from, to))
    let span: BlockSpan | null = null
    if (act === 'move') span = moveBlocks(tr, blocks, anyGoal(doc))
    if (act === 'turn') span = turnBlocks(tr, blocks, KINDS[dice(KINDS.length)])
    if (act === 'delete') tr.deleteSelection()
    if (act === 'copy') {
      const goal = anyGoal(doc)
      if (goal > from && goal < to) continue
      span = copyBlocks(tr, blocks, goal)
    }
    if (act === 'up' || act === 'down') {
      const goal = act === 'up' ? placeAbove(doc, from) : placeBelow(doc, to)
      if (goal !== null) span = moveBlocks(tr, blocks, goal)
      if (goal !== null && taken.length > 0) expect(tr.doc.eq(doc), story()).toBe(false)
    }

    if (act === 'inside') {
      const holders = blocksIn(doc).filter(({ node }) => canHoldBlocks(node))
      if (holders.length > 0) span = moveInside(tr, blocks, holders[dice(holders.length)].pos, dice(2) === 0)
    }
    if (act === 'join' && holdsText(blocks[0]) && joinWithAbove(tr, blocks[0]))
      expect(wordsInOrder(tr.doc), story()).toEqual(wordsInOrder(doc))
    if (act === 'indent') span = indentBlocks(tr, blocks)
    if (act === 'outdent') span = outdentBlocks(tr, blocks)
    if (act === 'indent' || act === 'outdent') {
      const keepsOrder = act === 'indent' || canHoldBlocks(blocks[blocks.length - 1].node)
      if (keepsOrder) expect(wordsInOrder(tr.doc), story()).toEqual(wordsInOrder(doc))
      expect(tr.doc.eq(doc), story()).toBe(span === null)
    }

    expect(() => tr.doc.check(), story()).not.toThrow()
    const expected = {
      delete: before.filter((word) => !taken.includes(word)),
      copy: [...before, ...taken].sort(),
      move: before,
      turn: before,
      up: before,
      down: before,
      inside: before,
      indent: before,
      outdent: before,
      join: before,
    }[act]
    expect(wordsIn(tr.doc), story()).toEqual(expected)
    if (!hasTouchingLists(doc)) expect(hasTouchingLists(tr.doc), story()).toBe(false)
    if (span) {
      const kept = BlockSelection.create(tr.doc, span.first, span.last)
      const chosen = wordsIn(tr.doc.cut(kept.from, kept.to))
      if (act === 'outdent') expect(chosen, story()).toEqual(expect.arrayContaining(taken))
      else expect(chosen, story()).toEqual(taken)
    }
    dropLonelyParents(tr)
    expect(() => tr.doc.check(), story()).not.toThrow()
    expect(wordsIn(tr.doc), story()).toEqual(expected)
    expect(blocksIn(tr.doc).some(({ node }) => node.type.name === 'nested' && node.childCount === 1), story()).toBe(false)
  }
})

test('어떤 줄을 위 줄 끝에 이어 붙여도 문서가 깨지지 않고 글자의 차례가 그대로다', () => {
  let joined = 0
  while (joined < JOINS) {
    const doc = anyDoc()
    const all = blocksIn(doc)
    const below = all[dice(all.length)]
    const above = lineBefore(doc, below.pos)
    if (!above || !holdsWords(above.node) || !holdsText(below) || !holdsWords(firstLineIn(below).node)) continue
    const { tr } = EditorState.create({ doc })
    const story = () => `${above.pos} < ${below.pos}\n${doc}\n${tr.doc}`
    const at = joinLines(tr, above, below)
    joined += 1
    expect(() => tr.doc.check(), story()).not.toThrow()
    expect(tr.doc.resolve(at).parent.isTextblock, story()).toBe(true)
    expect(wordsInOrder(tr.doc), story()).toEqual(wordsInOrder(doc))
    expect(blocksIn(tr.doc).length, story()).toBe(all.length - 1)
    if (!hasTouchingLists(doc)) expect(hasTouchingLists(tr.doc), story()).toBe(false)
    dropLonelyParents(tr)
    expect(() => tr.doc.check(), story()).not.toThrow()
    expect(wordsInOrder(tr.doc), story()).toEqual(wordsInOrder(doc))
  }
})
