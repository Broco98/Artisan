import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createPost, logIn, paragraph, savedBlocks, type Doc } from './studio.ts'

const words = ko.postEdit
const cell = (type: string) => (text: string): Doc => ({ type, content: [paragraph(text)] })
const table: Doc = {
  type: 'table',
  content: [
    { type: 'tableRow', content: ['이름', '언어', '별점'].map(cell('tableHeader')) },
    { type: 'tableRow', content: ['ferry', 'Rust', '다섯'].map(cell('tableCell')) },
    { type: 'tableRow', content: ['artisan', 'TS', '셋'].map(cell('tableCell')) },
  ],
}

const inTable = (page: Page, text: string) => page.locator('.tiptap table').getByText(text, { exact: true })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const pick = (page: Page, name: string) => page.getByRole('menuitem', { name }).click()

async function open(page: Page): Promise<string> {
  await logIn(page)
  const id = await createPost(page, '표 다루기', [paragraph('앞'), table, paragraph('뒤')])
  await page.goto(`/admin/posts/${id}`)
  await expect(inTable(page, 'ferry')).toBeVisible()
  return id
}

function textIn({ text, content = [] }: Doc): string {
  return text ?? content.map(textIn).join('')
}

async function expectTable(page: Page, id: string, rows: string[]) {
  const written = async () => {
    const saved = (await savedBlocks(page, id)).find(({ type }) => type === 'table')
    return saved?.content?.map((row) =>
      row.content!.map((each) => (each.type === 'tableHeader' ? `[${textIn(each)}]` : textIn(each))).join(' '),
    )
  }
  await expect.poll(written).toEqual(rows)
}

async function dragTo(page: Page, name: string, to: { x: number; y: number }) {
  const from = (await button(page, name).boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 8 })
}

test.describe('마우스', () => {
  test.use({ viewport: { width: 1400, height: 900 }, isMobile: false, hasTouch: false })

  test('행과 열의 손잡이는 마우스가 있는 칸을 따라오고, 누르면 그 줄을 골라 메뉴를 연다', async ({ page }) => {
    const id = await open(page)
    await inTable(page, 'Rust').hover()
    const row = (await inTable(page, 'ferry').boundingBox())!
    const grip = (await button(page, words.table.rowMenu).boundingBox())!
    expect(Math.abs(grip.y + grip.height / 2 - row.y - row.height / 2)).toBeLessThan(2)
    await button(page, words.table.rowMenu).click()
    await expect(page.locator('.selectedCell')).toHaveText(['ferry', 'Rust', '다섯'])
    await expect(page.getByRole('menuitem', { name: words.table.rowHead })).toHaveCount(0)
    await pick(page, words.table.rowAfter)
    await expect(page.getByRole('textbox', { name: words.body })).toBeFocused()
    await page.keyboard.type('새 행')
    await expectTable(page, id, ['[이름] [언어] [별점]', 'ferry Rust 다섯', '새 행  ', 'artisan TS 셋'])
    await inTable(page, 'Rust').hover()
    await button(page, words.table.columnMenu).click()
    await expect(page.locator('.selectedCell')).toHaveCount(4)
    await pick(page, words.blockMenu.delete)
    await expectTable(page, id, ['[이름] [별점]', 'ferry 다섯', '새 행 ', 'artisan 셋'])
    await page.keyboard.press('ControlOrMeta+z')
    await expectTable(page, id, ['[이름] [언어] [별점]', 'ferry Rust 다섯', '새 행  ', 'artisan TS 셋'])
  })

  test('손잡이를 끌면 행과 열의 차례가 바뀌고, 머리글은 첫 행에 남는다', async ({ page }) => {
    const id = await open(page)
    await inTable(page, 'artisan').hover()
    const top = (await inTable(page, '이름').boundingBox())!
    await dragTo(page, words.table.rowMenu, { x: top.x, y: top.y - 4 })
    await expect(page.locator('.block-line')).toBeVisible()
    await page.mouse.up()
    await expectTable(page, id, ['[artisan] [TS] [셋]', '이름 언어 별점', 'ferry Rust 다섯'])
    await inTable(page, '셋').hover()
    const first = (await inTable(page, 'artisan').boundingBox())!
    await dragTo(page, words.table.columnMenu, { x: first.x, y: first.y })
    await page.mouse.up()
    await expectTable(page, id, ['[셋] [artisan] [TS]', '별점 이름 언어', '다섯 ferry Rust'])
    await expect(page.locator('.block-line, .block-ghost')).toHaveCount(0)
  })

  test('표를 블록으로 고른 채로도 행과 열의 손잡이를 바로 쓴다', async ({ page }) => {
    const id = await open(page)
    await inTable(page, 'Rust').click()
    await page.keyboard.press('Escape')
    await expect(page.locator('.chosen-block')).toHaveCount(1)
    await inTable(page, 'ferry').hover()
    await button(page, words.table.rowMenu).click()
    await pick(page, words.blockMenu.delete)
    await expectTable(page, id, ['[이름] [언어] [별점]', 'artisan TS 셋'])
  })

  test('가장자리를 누르면 한 줄, 끌면 여러 줄이 늘고, 안으로 끌면 빈 줄만 사라진다', async ({ page }) => {
    const id = await open(page)
    await inTable(page, '셋').hover()
    await button(page, words.table.addRow).click()
    await expectTable(page, id, ['[이름] [언어] [별점]', 'ferry Rust 다섯', 'artisan TS 셋', '  '])
    await page.locator('.tiptap td').last().hover()
    const corner = (await button(page, words.table.addBoth).boundingBox())!
    await dragTo(page, words.table.addBoth, { x: corner.x + 128, y: corner.y + 52 })
    await expect(page.locator('.table-preview')).toHaveAttribute('data-size', '4 × 5')
    await page.mouse.up()
    await expectTable(page, id, ['[이름] [언어] [별점] []', 'ferry Rust 다섯 ', 'artisan TS 셋 ', '   ', '   '])
    await page.locator('.tiptap td').last().hover()
    const start = (await inTable(page, '이름').boundingBox())!
    await dragTo(page, words.table.addBoth, { x: start.x, y: start.y })
    await page.mouse.up()
    await expectTable(page, id, ['[이름] [언어] [별점]', 'ferry Rust 다섯', 'artisan TS 셋'])
  })
})

test('휴대폰에서는 자판으로 다른 칸에 가도 손잡이가 커서를 따라가고, 표를 나가면 사라진다', async ({ page }) => {
  await open(page)
  await inTable(page, 'ferry').tap()
  const grip = button(page, words.table.rowMenu)
  const besideLine = (text: string) =>
    expect
      .poll(async () => {
        const [handle, line] = [await grip.boundingBox(), await inTable(page, text).boundingBox()]
        return handle && line && Math.abs(handle.y + handle.height / 2 - line.y - line.height / 2)
      })
      .toBeLessThan(2)
  await besideLine('ferry')
  await page.keyboard.press('ArrowDown')
  await besideLine('artisan')
  await page.keyboard.press('ArrowDown')
  await expect(grip).toBeHidden()
})

test('휴대폰에서는 칸을 누르면 손잡이가 나오고, 아래 표 도구도 같은 일을 한다', async ({ page }) => {
  const id = await open(page)
  await inTable(page, 'ferry').tap()
  await button(page, words.table.rowMenu).tap()
  await pick(page, words.blockMenu.duplicate)
  await expectTable(page, id, ['[이름] [언어] [별점]', 'ferry Rust 다섯', 'ferry Rust 다섯', 'artisan TS 셋'])
  await inTable(page, '이름').tap()
  const tools = page.getByRole('toolbar', { name: words.table.label })
  await tools.getByRole('button', { name: words.table.deleteRow }).tap()
  await expectTable(page, id, ['[ferry] [Rust] [다섯]', 'ferry Rust 다섯', 'artisan TS 셋'])
})
