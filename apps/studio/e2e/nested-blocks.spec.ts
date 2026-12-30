import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createCategory, createPost, logIn, paragraph, savedBlocks, type Doc } from './studio.ts'

test.use({ viewport: { width: 1400, height: 900 }, isMobile: false, hasTouch: false })

const words = ko.postEdit
const holding = (type: string, ...content: Doc[]): Doc => ({ type, content })
const list = (...content: Doc[]): Doc => holding('bulletList', ...content)
const item = (text: string, ...inside: Doc[]): Doc => holding('listItem', paragraph(text), ...inside)
const line = (page: Page, text: string) => page.locator('.tiptap').getByText(text, { exact: true })

async function open(page: Page, ...content: Doc[]): Promise<string> {
  await logIn(page)
  const id = await createPost(page, '블록 안의 블록', content)
  await page.goto(`/admin/posts/${id}`)
  await expect(page.getByRole('textbox', { name: words.body })).toBeVisible()
  return id
}

function outline({ type, content = [], text }: Doc): string {
  if (type === 'text') return text ?? ''
  const inside = content.map(outline)
  return type === 'paragraph' ? inside.join('') || '_' : `${type}(${inside.join(',')})`
}

async function expectSaved(page: Page, id: string, blocks: string) {
  await expect.poll(async () => (await savedBlocks(page, id)).map(outline).join(' ')).toBe(blocks)
}

async function drag(page: Page, from: string, to: { text: string; right: number }) {
  await line(page, from).hover()
  const grip = page.getByRole('button', { name: words.blockMenu.label })
  const start = (await grip.boundingBox())!
  const goal = (await line(page, to.text).boundingBox())!
  await page.mouse.move(start.x + 8, start.y + 12)
  await page.mouse.down()
  await page.mouse.move(goal.x + to.right, goal.y + goal.height - 3, { steps: 8 })
  await expect(page.locator('.block-line')).toBeVisible()
  await page.mouse.up()
}

test('끌어서 문단, 항목, 콜아웃, 인용 안에 넣고, 왼쪽으로 끌어 다시 꺼낸다', async ({ page }) => {
  const id = await open(
    page,
    paragraph('가'),
    paragraph('나'),
    list(item('항목')),
    holding('callout', paragraph('콜')),
    holding('blockquote', paragraph('인')),
    paragraph('끝'),
  )
  await drag(page, '나', { text: '가', right: 60 })
  await expectSaved(page, id, 'nested(가,나) bulletList(listItem(항목)) callout(콜) blockquote(인) 끝')
  await drag(page, '나', { text: '항목', right: 60 })
  await expectSaved(page, id, '가 bulletList(listItem(항목,나)) callout(콜) blockquote(인) 끝')
  await drag(page, '나', { text: '콜', right: 60 })
  await expectSaved(page, id, '가 bulletList(listItem(항목)) callout(콜,나) blockquote(인) 끝')
  await drag(page, '항목', { text: '인', right: 60 })
  await expectSaved(page, id, '가 callout(콜,나) blockquote(인,bulletList(listItem(항목))) 끝')
  await drag(page, '가', { text: '나', right: -60 })
  await expectSaved(page, id, 'callout(콜,나) 가 blockquote(인,bulletList(listItem(항목))) 끝')
  await page.keyboard.press('ControlOrMeta+z')
  await expectSaved(page, id, '가 callout(콜,나) blockquote(인,bulletList(listItem(항목))) 끝')
})

test('Tab으로 위 블록 안에 들어가고 Shift+Tab으로 나오며, 뒤따르던 형제는 나온 블록에 딸린다', async ({ page }) => {
  const id = await open(page, paragraph('가'), paragraph('나'), paragraph('다'), holding('codeBlock', { type: 'text', text: 'x' }), paragraph('라'))
  await line(page, '나').click()
  await page.keyboard.press('Tab')
  await expectSaved(page, id, 'nested(가,나) 다 codeBlock(x) 라')
  await line(page, '다').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Tab')
  await page.keyboard.type('!')
  await expectSaved(page, id, 'nested(가,나,다!) codeBlock(x) 라')
  await line(page, '나').click()
  await page.keyboard.press('Shift+Tab')
  await expectSaved(page, id, '가 nested(나,다!) codeBlock(x) 라')
  await line(page, '라').click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  await expect(page.locator('.chosen-block')).toHaveText(['라'])
  await expectSaved(page, id, '가 nested(나,다!) codeBlock(x) 라')
})

test('들여 쓸 수 없는 줄에서 Tab을 눌러도 커서가 본문에 남고, 코드에서는 Tab이 들여 쓴다', async ({ page }) => {
  const id = await open(page, paragraph(''), holding('codeBlock'), paragraph('끝'))
  const body = page.getByRole('textbox', { name: words.body })

  await body.locator(':scope > p').first().click()
  await page.keyboard.press('Tab')
  await page.keyboard.type('탭')
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.type('뒤')
  await expect(body).toBeFocused()

  await body.locator('pre').click()
  await page.keyboard.type('a')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.type('b')
  await expect(body).toBeFocused()
  await expectSaved(page, id, '탭뒤 codeBlock(a\n  b) 끝')
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.type('c')
  await expectSaved(page, id, '탭뒤 codeBlock(a\nbc) 끝')
  await expect(page.getByRole('textbox', { name: words.titleLabel })).toHaveValue('블록 안의 블록')
})

test('안쪽 줄에서 Enter는 같은 깊이에 줄을 잇고, 빈 줄의 Enter와 맨 앞의 Backspace는 밖으로 나온다', async ({ page }) => {
  const id = await open(page, list(item('항목', paragraph('안쪽'))), paragraph('끝'))
  await line(page, '안쪽').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('둘')
  await expectSaved(page, id, 'bulletList(listItem(항목,안쪽,둘)) 끝')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('밖')
  await expectSaved(page, id, 'bulletList(listItem(항목,안쪽,둘)) 밖 끝')
  await line(page, '둘').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Backspace')
  await expectSaved(page, id, 'bulletList(listItem(항목,안쪽)) 둘 밖 끝')
  await line(page, '항목').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Backspace')
  await expectSaved(page, id, 'nested(항목,안쪽) 둘 밖 끝')
})

test('콜아웃 안에서도 / 메뉴로 블록을 넣고, 발행하면 독자에게 같은 모양으로 보인다', async ({ page }) => {
  const id = await open(page, holding('callout', paragraph('콜아웃')), paragraph('끝'))
  for (const [name, text] of [['코드', 'let x'], ['표', '칸']]) {
    await line(page, '콜아웃').click()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await page.keyboard.type(`/${name}`)
    await expect(page.getByRole('option').first()).toContainText(name)
    await page.keyboard.press('Enter')
    await page.keyboard.type(text)
  }
  const row = 'tableRow(tableHeader(칸),tableHeader(_),tableHeader(_)),tableRow(tableCell(_),tableCell(_),tableCell(_))'
  const saved = async () => outline((await savedBlocks(page, id))[0]).replaceAll(' ', '')
  await expect.poll(saved).toContain(`table(${row}`)
  await expect.poll(saved).toContain('codeBlock(letx)')
  const post = await (await page.request.get(`/api/posts/${id}`)).json()
  const category_id = await createCategory(page, '안에 넣기')
  const headers = { 'X-Artisan': '1' }
  const kept = await page.request.put(`/api/posts/${id}`, { headers, data: { version: post.version, title: post.title, body: post.body, category_id } })
  const published = await page.request.post(`/api/posts/${id}/publish`, { headers, data: { version: (await kept.json()).version } })
  await page.goto(`/posts/${(await published.json()).number}`)
  await expect(page.locator('.post-body aside[data-callout] table')).toBeVisible()
  await expect(page.locator('.post-body aside[data-callout] pre')).toHaveText('let x')
})
