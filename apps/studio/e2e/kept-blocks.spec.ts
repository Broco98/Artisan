import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createPost, logIn, paragraph, savedBlocks, type Doc } from './studio.ts'

test.use({ viewport: { width: 1400, height: 900 }, isMobile: false, hasTouch: false })

const png = readFileSync(new URL('../../server/tests/fixtures/images/ownership.png', import.meta.url))
const words = ko.postEdit
const address = 'https://notion.so/page'
const holding = (type: string, ...content: Doc[]): Doc => ({ type, content })
const list = (...content: Doc[]): Doc => holding('bulletList', ...content)
const item = (text: string, ...inside: Doc[]): Doc => holding('listItem', paragraph(text), ...inside)
const cell = (type: string) => (text: string): Doc => holding(type, paragraph(text))
const table = holding(
  'table',
  holding('tableRow', ...['가', '나'].map(cell('tableHeader'))),
  holding('tableRow', ...['다', '라'].map(cell('tableCell'))),
)
const rule: Doc = { type: 'horizontalRule' }

const body = (page: Page) => page.getByRole('textbox', { name: words.body })
const chosen = (page: Page) => page.locator('.chosen-block')
const emptyLine = (page: Page) => body(page).locator(':scope > p').filter({ hasText: /^$/ }).first()

const thrownInPage: Error[] = []

test.beforeEach(({ page }) => {
  thrownInPage.length = 0
  page.on('pageerror', (error) => thrownInPage.push(error))
})

test.afterEach(() => {
  expect(thrownInPage).toEqual([])
})

async function open(page: Page, ...content: Doc[]): Promise<string> {
  await logIn(page)
  const id = await createPost(page, '지워지지 않는 블록', content)
  await page.goto(`/admin/posts/${id}`)
  await expect(body(page)).toBeVisible()
  return id
}

function outline({ type, content = [], text, marks = [] }: Doc): string {
  const link = marks.find((mark) => mark.type === 'link')
  if (type === 'text') return link ? `[${text}](${String(link.attrs?.href)})` : (text ?? '')
  const inside = content.map(outline)
  return type === 'paragraph' ? inside.join('') || '_' : `${type}(${inside.join(',')})`
}

async function expectSaved(page: Page, id: string, blocks: string) {
  await expect.poll(async () => (await savedBlocks(page, id)).map(outline).join(' ')).toBe(blocks)
}

interface WrittenLine {
  isTextblock: boolean
  textContent: string
}

interface HeldByBody {
  editor: {
    state: { doc: { descendants(visit: (node: WrittenLine, pos: number) => void): void } }
    commands: { setTextSelection(at: number): boolean }
    view: { focus(): void }
  }
}

async function caretIn(page: Page, text: string, offset: number) {
  await body(page).evaluate(
    (element, { text, offset }) => {
      const { editor } = element as unknown as HeldByBody
      let start = -1
      editor.state.doc.descendants((node, pos) => {
        if (start < 0 && node.isTextblock && node.textContent === text) start = pos + 1
      })
      if (start < 0) throw new Error(`no line reads ${text}`)
      editor.commands.setTextSelection(start + offset)
      editor.view.focus()
    },
    { text, offset },
  )
}

const caretBefore = (page: Page, text: string) => caretIn(page, text, 0)
const caretAfter = (page: Page, text: string) => caretIn(page, text, text.length)

async function paste(page: Page, type: 'text/plain' | 'text/html', copied: string) {
  await body(page).evaluate(
    (element, { type, copied }) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData(type, copied)
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
    },
    { type, copied },
  )
}

async function uploadedFigure(page: Page): Promise<Doc> {
  await logIn(page)
  const reply = await page.request.post('/api/images', {
    headers: { 'X-Artisan': '1' },
    multipart: { file: { name: 'image', mimeType: 'image/png', buffer: png } },
  })
  expect(reply.ok(), await reply.text()).toBe(true)
  const { url, width, height } = (await reply.json()) as { url: string; width: number; height: number }
  return { type: 'figure', attrs: { src: url, width, height, caption: '' } }
}

test('문단 끝에서 Delete를 누르면 아래 목록이 골라지지 않고, 다음 줄의 글자가 붙고 딸린 블록은 남는다', async ({ page }) => {
  const id = await open(page, paragraph('위'), list(item('가', list(item('가의 안'))), item('나')), paragraph('끝'))
  await caretAfter(page, '위')
  await page.keyboard.press('Delete')
  await page.keyboard.type('!')
  await expectSaved(page, id, 'nested(위!가,bulletList(listItem(가의 안))) bulletList(listItem(나)) 끝')
  await caretAfter(page, '가의 안')
  await page.keyboard.press('Delete')
  await page.keyboard.type('?')
  await expectSaved(page, id, 'nested(위!가,bulletList(listItem(가의 안?나))) 끝')
})

async function putRule(page: Page) {
  await page.keyboard.type('/구분선')
  await expect(page.getByRole('option').first()).toContainText(words.blocks.horizontalRule)
  await page.keyboard.press('Enter')
}

test('구분선을 넣으면 뒤따르는 목록이나 콜아웃이 골라지지 않고, 이어 친 글자는 그 첫 줄이나 그림 앞의 새 줄에 써진다', async ({ page }) => {
  const figure = await uploadedFigure(page)
  const callout = holding('callout', paragraph('콜'))
  const id = await open(page, list(item('가'), item(''), item('다')), paragraph(''), callout, paragraph(''), figure, paragraph('끝'))
  await body(page).locator('li').nth(1).click()
  await putRule(page)
  await page.keyboard.type('뒤')
  await expect(chosen(page)).toHaveCount(0)
  const lists = 'bulletList(listItem(가)) horizontalRule() bulletList(listItem(뒤다))'
  await expectSaved(page, id, `${lists} _ callout(콜) _ figure() 끝`)
  await emptyLine(page).click()
  await putRule(page)
  await page.keyboard.type('앞')
  await expectSaved(page, id, `${lists} horizontalRule() callout(앞콜) _ figure() 끝`)
  await emptyLine(page).click()
  await putRule(page)
  await page.keyboard.type('새 줄')
  await expect(chosen(page)).toHaveCount(0)
  await expectSaved(page, id, `${lists} horizontalRule() callout(앞콜) horizontalRule() 새 줄 figure() 끝`)
})

test('콜아웃, 인용, 목록 바로 아래 줄의 맨 앞에서 Backspace를 누르면 그 줄이 안으로 들어가지 않고 위 줄 끝에 붙는다', async ({ page }) => {
  const id = await open(
    page,
    holding('callout', paragraph('콜')),
    paragraph(''),
    holding('blockquote', paragraph('인')),
    paragraph(''),
    list(item('항목', list(item('안쪽')))),
    paragraph(''),
    paragraph('끝'),
  )
  for (const mark of ['1', '2', '3']) {
    await emptyLine(page).click()
    await page.keyboard.press('Backspace')
    await page.keyboard.type(mark)
  }
  await expectSaved(page, id, 'callout(콜1) blockquote(인2) bulletList(listItem(항목,bulletList(listItem(안쪽3)))) 끝')
  await caretBefore(page, '끝')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('+')
  await expectSaved(page, id, 'callout(콜1) blockquote(인2) bulletList(listItem(항목,bulletList(listItem(안쪽3+끝)))) _')
  await emptyLine(page).click()
  await page.keyboard.press('Backspace')
  await page.keyboard.type('=')
  await expectSaved(page, id, 'callout(콜1) blockquote(인2) bulletList(listItem(항목,bulletList(listItem(안쪽3+끝=)))) _')
})

test('항목이나 콜아웃의 끝에서 Delete를 누르면 다음 줄이 그 줄에 붙고, 한 번에 되돌려진다', async ({ page }) => {
  const id = await open(
    page,
    list(item('가'), item('나', list(item('나의 안')))),
    holding('callout', paragraph('콜')),
    paragraph('뒤'),
    paragraph('끝'),
  )
  await caretAfter(page, '가')
  await page.keyboard.press('Delete')
  await page.keyboard.type('+')
  const joinedItems = 'bulletList(listItem(가+나,bulletList(listItem(나의 안))))'
  await expectSaved(page, id, `${joinedItems} callout(콜) 뒤 끝`)
  await caretAfter(page, '콜')
  await page.keyboard.press('Delete')
  await page.keyboard.type('-')
  await expectSaved(page, id, `${joinedItems} callout(콜-뒤) 끝`)
  await page.keyboard.press('ControlOrMeta+z')
  await page.keyboard.press('ControlOrMeta+z')
  await expectSaved(page, id, `${joinedItems} callout(콜) 뒤 끝`)
})

test('표의 칸에 목록과 구분선이 든 글을 붙여도 표는 쪼개지지 않고, 글자만 그 칸에 줄마다 들어간다', async ({ page }) => {
  const id = await open(page, paragraph('앞'), table, paragraph('뒤'))
  await caretAfter(page, '라')
  await paste(page, 'text/html', '<ul><li>하나</li><li><strong>둘</strong></li></ul><hr><h2>셋</h2><pre><code>넷</code></pre>')
  await page.keyboard.type('!')
  const rows = 'tableRow(tableHeader(가),tableHeader(나)),tableRow(tableCell(다),tableCell(라하나,둘,셋,넷!))'
  await expectSaved(page, id, `앞 table(${rows}) 뒤`)
  await expect(body(page).locator('td strong')).toHaveText('둘')
})

test('글자 사이에 붙여 넣은 주소는 이웃한 글자와 끝 글자나 첫 글자가 같아도 처음부터 끝까지 링크가 된다', async ({ page }) => {
  const id = await open(page, paragraph('hello'), paragraph('ahb'))
  await caretIn(page, 'hello', 2)
  await paste(page, 'text/plain', address)
  await caretIn(page, 'ahb', 1)
  await paste(page, 'text/plain', address)
  await expectSaved(page, id, `he[${address}](${address})llo a[${address}](${address})hb`)
})

test('그림과 구분선은 눌러 고른 채 글자를 쳐도 남고, 아래 줄의 Backspace와 위 줄의 Delete는 지우기 전에 먼저 고른다', async ({ page }) => {
  const figure = await uploadedFigure(page)
  const id = await open(page, paragraph('위'), figure, paragraph('아래'), rule, paragraph('끝'))

  await body(page).locator('figure img').click()
  await expect(chosen(page).locator('figure')).toHaveCount(1)
  await page.keyboard.type('x')
  await page.keyboard.press('Enter')
  await page.keyboard.type('줄')
  await expectSaved(page, id, '위 figure() 줄아래 horizontalRule() 끝')

  await body(page).locator('hr').click()
  await expect(body(page).locator('hr.chosen-block')).toHaveCount(1)
  await page.keyboard.type('x')
  await page.keyboard.press('Escape')
  await page.keyboard.type('!')
  await expectSaved(page, id, '위 figure() 줄아래! horizontalRule() 끝')

  await caretAfter(page, '줄아래!')
  await page.keyboard.press('Delete')
  await expect(body(page).locator('hr.chosen-block')).toHaveCount(1)
  await page.keyboard.type('x')
  await page.keyboard.press('Escape')
  await page.keyboard.type('?')
  await expectSaved(page, id, '위 figure() 줄아래!? horizontalRule() 끝')

  await caretBefore(page, '줄아래!?')
  await page.keyboard.press('Backspace')
  await expect(chosen(page).locator('figure')).toHaveCount(1)
  await page.keyboard.type('x')
  await expectSaved(page, id, '위 figure() 줄아래!? horizontalRule() 끝')
  await page.keyboard.press('Backspace')
  await expectSaved(page, id, '위 줄아래!? horizontalRule() 끝')
})

test('그림을 고른 채로도 캡션을 눌러 고쳐 쓸 수 있다', async ({ page }) => {
  const figure = await uploadedFigure(page)
  const id = await open(page, paragraph('위'), figure, paragraph('끝'))
  await body(page).locator('figure img').click()
  await expect(chosen(page)).toHaveCount(1)
  const caption = body(page).getByRole('textbox', { name: words.figure.caption })
  await caption.click()
  await page.keyboard.type('바다')
  await page.keyboard.press('Enter')
  await page.keyboard.type('아래 ')
  await expect(caption).toHaveValue('바다')
  await expect.poll(async () => (await savedBlocks(page, id))[1].attrs?.caption).toBe('바다')
  await expectSaved(page, id, '위 figure() 아래 끝')
})

test('화살표로 구분선과 그림을 지나가면 커서는 그 너머의 줄로 가고, 이어 친 글자가 블록을 지우지 않는다', async ({ page }) => {
  const figure = await uploadedFigure(page)
  const id = await open(page, paragraph('위'), rule, figure, paragraph('아래'))
  await caretAfter(page, '위')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.type('ㄱ')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.type('ㄴ')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.type('ㄷ')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.type('ㄹ')
  await expect(chosen(page)).toHaveCount(0)
  await expectSaved(page, id, '위ㄴㄹ horizontalRule() figure() ㄷㄱ아래')
})

test('그림 아래의 빈 줄은 Backspace로 지워지며 그림이 골라지고, 맨 위의 구분선 위로는 화살표로 올라가 쓸 수 있다', async ({ page }) => {
  const figure = await uploadedFigure(page)
  const id = await open(page, rule, paragraph('가'), figure, paragraph(''), paragraph('끝'))
  await emptyLine(page).click()
  await page.keyboard.press('Backspace')
  await expect(chosen(page).locator('figure')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.keyboard.type('.')
  await expectSaved(page, id, 'horizontalRule() 가. figure() 끝')
  await caretBefore(page, '가.')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.type('위')
  await expectSaved(page, id, '위 horizontalRule() 가. figure() 끝')
})

test('표 아래 줄의 맨 앞에서 Backspace를 누르고 글자를 쳐도 칸의 글자는 지워지지 않는다', async ({ page }) => {
  const id = await open(page, paragraph('앞'), table, paragraph('뒤'))
  await caretBefore(page, '뒤')
  await page.keyboard.press('Backspace')
  await expect(body(page).locator('table.chosen-block, .chosen-block table')).toHaveCount(1)
  await page.keyboard.type('x')
  await page.keyboard.press('Escape')
  await page.keyboard.type('!')
  const rows = 'tableRow(tableHeader(가),tableHeader(나)),tableRow(tableCell(다),tableCell(라!))'
  await expectSaved(page, id, `앞 table(${rows}) 뒤`)
})
