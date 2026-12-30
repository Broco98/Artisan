import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createPost, logIn, paragraph, savedBlocks, type Doc } from './studio.ts'

test.use({ viewport: { width: 1400, height: 900 }, isMobile: false, hasTouch: false })

const words = ko.postEdit
const list = (...content: Doc[]): Doc => ({ type: 'bulletList', content })
const item = (text: string, ...inside: Doc[]): Doc => ({ type: 'listItem', content: [paragraph(text), ...inside] })

const body = (page: Page) => page.getByRole('textbox', { name: words.body })
const line = (page: Page, text: string) => page.locator('.tiptap').getByText(text, { exact: true })
const chosen = (page: Page) => page.locator('.chosen-block')
const SMOOTH_SCROLL_WOULD_HAVE_MOVED = 300
const grip = (page: Page) => page.getByRole('button', { name: words.blockMenu.label })

async function open(page: Page, ...content: Doc[]): Promise<string> {
  await logIn(page)
  const id = await createPost(page, '블록 다루기', content)
  await page.goto(`/admin/posts/${id}`)
  await expect(body(page)).toBeVisible()
  return id
}

function outline({ type, content = [], text }: Doc): string {
  if (type === 'text') return text ?? ''
  const inside = content.map(outline).filter(Boolean)
  return type === 'paragraph' ? inside.join('') : `${type}(${inside.join(',')})`
}

async function expectSaved(page: Page, id: string, blocks: string) {
  await expect.poll(async () => (await savedBlocks(page, id)).map(outline).filter(Boolean).join(' ')).toBe(blocks)
}

async function drag(page: Page, from: string, to: { text: string; right?: number; below?: boolean }, copying = false) {
  await line(page, from).hover()
  await expect(grip(page)).toBeVisible()
  const start = (await grip(page).boundingBox())!
  const goal = (await line(page, to.text).boundingBox())!
  await page.mouse.move(start.x + 8, start.y + 12)
  await page.mouse.down()
  if (copying) await page.keyboard.down('Alt')
  await page.mouse.move(goal.x + (to.right ?? 5), goal.y + (to.below ? goal.height - 3 : 3), { steps: 8 })
  await expect(page.locator('.block-line')).toBeVisible()
  await page.mouse.up()
  if (copying) await page.keyboard.up('Alt')
  await expect(page.locator('.block-line, .block-ghost')).toHaveCount(0)
}

test('블록 옆 단추는 글에서 단추까지 천천히 옮겨 가도 사라지지 않고, 줄의 먼 여백에서도 나타난다', async ({ page }) => {
  await open(page, paragraph('첫 줄'), paragraph('둘째 줄'))
  const area = (await line(page, '둘째 줄').boundingBox())!
  const y = area.y + area.height / 2
  await page.mouse.move(area.x + 60, y)
  await expect(grip(page)).toBeVisible()
  const handle = (await grip(page).boundingBox())!
  for (let x = area.x + 60; x > handle.x + 4; x -= 2) {
    await page.mouse.move(x, y)
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    expect(await grip(page).isVisible(), `x ${x - area.x}`).toBe(true)
  }
  await page.mouse.move(area.x + 60, area.y - 200)
  await expect(grip(page)).toBeHidden()
  const main = (await page.locator('.main').boundingBox())!
  await page.mouse.move(main.x + main.width - 4, y)
  await expect(grip(page)).toBeVisible()
  await expect.poll(async () => Math.abs((await grip(page).boundingBox())!.y - handle.y)).toBeLessThan(1)
})

test('손잡이를 누르면 메뉴가 열려 블록을 바꾸고, 복제하고, 지우며, 하나씩 되돌린다', async ({ page }) => {
  const id = await open(page, paragraph('하나'), paragraph('둘'), paragraph('셋'))
  await line(page, '둘').hover()
  await grip(page).click()
  await expect(chosen(page)).toHaveText(['둘'])
  await page.getByRole('menuitem', { name: words.toolbar.turnInto }).click()
  await page.getByRole('menuitem', { name: words.blocks.heading2, exact: true }).click()
  await expect(chosen(page)).toHaveText(['둘'])
  await page.keyboard.press('ControlOrMeta+d')
  await expectSaved(page, id, '하나 heading(둘) heading(둘) 셋')
  await page.keyboard.press('Backspace')
  await expectSaved(page, id, '하나 heading(둘) 셋')
  await page.keyboard.press('ControlOrMeta+z')
  await expectSaved(page, id, '하나 heading(둘) heading(둘) 셋')
  await page.keyboard.press('ControlOrMeta+z')
  await expectSaved(page, id, '하나 heading(둘) 셋')
})

test('Esc로 블록을 고르면 화살표로 옮겨 다니고, 늘리고, 자리를 바꾸고, Enter로 다시 쓴다', async ({ page }) => {
  const id = await open(page, paragraph('하나'), list(item('가', list(item('가의 안'))), item('나')), paragraph('끝'))
  await line(page, '나').click()
  await page.keyboard.press('Escape')
  await expect(chosen(page)).toHaveText(['나'])
  await page.keyboard.type('글자는 써지지 않는다')
  await page.keyboard.press('ArrowUp')
  await expect(chosen(page)).toHaveText(['가의 안'])
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await expect(chosen(page)).toHaveText(['나', '끝'])
  await page.keyboard.press('Shift+ArrowUp')
  await page.keyboard.press('ControlOrMeta+Shift+ArrowUp')
  await expectSaved(page, id, '하나 bulletList(listItem(나),listItem(가,bulletList(listItem(가의 안)))) 끝')
  await page.keyboard.press('Enter')
  await page.keyboard.type('!')
  await expect(line(page, '나!')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+a')
  await expect(chosen(page)).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+a')
  await expect(chosen(page)).toHaveText(['하나', '나!', '가가의 안', '끝'])
})

test('블록을 고른 채 자동 저장이 끝나도, 눌러서 이어 쓸 수 있다', async ({ page }) => {
  await open(page, paragraph('하나'), paragraph('둘'))
  await line(page, '둘').click()
  await page.keyboard.type('!')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('status')).toHaveText(words.save.saved)
  await line(page, '하나').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' 이어서')
  await expect(line(page, '하나 이어서')).toBeVisible()
})

test('여백에서 끌면 블록이 통째로, 글자 위에서 끌면 글자가 골라진다', async ({ page }) => {
  const id = await open(page, paragraph('하나'), paragraph('둘'), list(item('가'), item('나'), item('다')), paragraph('끝'))
  const main = (await page.locator('.main').boundingBox())!
  const two = (await line(page, '둘').boundingBox())!
  const inside = (await line(page, '나').boundingBox())!
  for (const x of [main.x + 6, two.x + two.width + 30]) {
    await page.mouse.move(x, two.y + 8)
    await page.mouse.down()
    await page.mouse.move(two.x + 200, inside.y + 8, { steps: 6 })
    await expect(chosen(page)).toHaveText(['둘', '가', '나'])
    await page.mouse.up()
    await expect(chosen(page)).toHaveText(['둘', '가', '나'])
    await line(page, '끝').click()
    await expect(chosen(page)).toHaveCount(0)
  }
  const one = (await line(page, '하나').boundingBox())!
  await page.mouse.move(one.x + 2, one.y + 15)
  await page.mouse.down()
  await page.mouse.move(two.x + 10, two.y + 15, { steps: 6 })
  await page.mouse.up()
  await expect(chosen(page)).toHaveCount(0)
  expect(await page.evaluate(() => getSelection()!.toString())).toContain('하나')

  await line(page, '둘').click()
  await page.keyboard.press('Escape')
  await line(page, '나').click({ modifiers: ['Shift'] })
  await expect(chosen(page)).toHaveText(['둘', '가', '나'])
  await page.keyboard.press('Delete')
  await expectSaved(page, id, '하나 bulletList(listItem(다)) 끝')
})

test('목록 항목도 하나씩 끌어 옮기고, 오른쪽에 놓으면 안으로 들어가며, Alt를 누르면 복제한다', async ({ page }) => {
  const id = await open(page, paragraph('하나'), list(item('가'), item('나'), item('다')), paragraph('끝'))
  await drag(page, '다', { text: '가', right: 60, below: true })
  await expectSaved(page, id, '하나 bulletList(listItem(가,bulletList(listItem(다))),listItem(나)) 끝')
  await drag(page, '하나', { text: '나' })
  await expectSaved(page, id, 'bulletList(listItem(가,bulletList(listItem(다)))) 하나 bulletList(listItem(나)) 끝')
  await drag(page, '끝', { text: '하나' }, true)
  await expectSaved(page, id, 'bulletList(listItem(가,bulletList(listItem(다)))) 끝 하나 bulletList(listItem(나)) 끝')

  await line(page, '하나').hover()
  const start = (await grip(page).boundingBox())!
  await page.mouse.move(start.x + 8, start.y + 12)
  await page.mouse.down()
  await page.mouse.move(start.x + 40, start.y + 120, { steps: 5 })
  await page.keyboard.press('Escape')
  await expect(page.locator('.block-ghost')).toHaveCount(0)
  await page.mouse.up()
  await expectSaved(page, id, 'bulletList(listItem(가,bulletList(listItem(다)))) 끝 하나 bulletList(listItem(나)) 끝')
})

test('+는 아래에, Alt를 누르면 위에 줄을 더해 블록 메뉴를 열고, 고르지 않고 떠나면 /를 남기지 않는다', async ({ page }) => {
  const id = await open(page, paragraph('하나'), list(item('가'), item('나')))
  const add = page.getByRole('button', { name: words.addBelow, exact: true })
  await line(page, '가').hover()
  await add.click()
  await page.keyboard.type('제목 1')
  await expect(page.getByRole('option')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await page.keyboard.type('목록 사이 제목')
  await expectSaved(page, id, '하나 bulletList(listItem(가)) heading(목록 사이 제목) bulletList(listItem(나))')

  await line(page, '하나').hover()
  await add.click({ modifiers: ['Alt'] })
  await expect(page.getByRole('listbox')).toBeVisible()
  await line(page, '나').click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(body(page).locator(':scope > p').first()).toHaveText('')
  await line(page, '목록 사이 제목').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Backspace')
  await expectSaved(page, id, '하나 bulletList(listItem(가)) 목록 사이 제목 bulletList(listItem(나))')
})

test('긴 글의 가운데에서 / 메뉴를 열어도 화면이 쓰던 줄을 떠나지 않는다', async ({ page }) => {
  const lines = Array.from({ length: 60 }, (_, at) => (at === 30 ? '' : `문단 ${at + 1}`))
  await open(page, ...lines.map(paragraph))
  const scrolled = () => page.evaluate(() => window.scrollY)
  const staysAt = async (expected: number) => {
    await page.waitForTimeout(SMOOTH_SCROLL_WOULD_HAVE_MOVED)
    expect(Math.abs((await scrolled()) - expected)).toBeLessThan(8)
  }

  await body(page).locator(':scope > p').nth(30).click()
  const whileTyping = await scrolled()
  expect(whileTyping).toBeGreaterThan(0)
  await page.keyboard.type('/')
  await expect(page.getByRole('listbox')).toBeVisible()
  await staysAt(whileTyping)
  await page.keyboard.press('ArrowUp')
  await staysAt(whileTyping)
  await page.keyboard.press('Escape')

  await line(page, '문단 30').hover()
  await page.getByRole('button', { name: words.addBelow, exact: true }).click({ modifiers: ['Alt'] })
  await expect(page.getByRole('listbox')).toBeVisible()
  await staysAt(whileTyping)
  await expect(line(page, '문단 30')).toBeInViewport({ ratio: 1 })
  await expect(body(page)).toBeFocused()
})

test('고른 블록을 오려 붙이면 목록과 서식이 그대로 옮겨 간다', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const id = await open(page, list(item('가'), item('나')), paragraph('하나'), paragraph(''))
  await line(page, '나').click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('ControlOrMeta+x')
  await expectSaved(page, id, 'bulletList(listItem(가))')
  await body(page).locator(':scope > p').last().click()
  await page.keyboard.press('ControlOrMeta+v')
  await expectSaved(page, id, 'bulletList(listItem(가)) bulletList(listItem(나)) 하나')
})

test('⌘ /로 메뉴를 열어 키보드만으로 블록을 바꾼다', async ({ page }) => {
  const id = await open(page, paragraph('하나'), paragraph('둘'))
  await line(page, '둘').click()
  await page.keyboard.press('ControlOrMeta+/')
  await expect(page.getByRole('menuitem', { name: words.toolbar.turnInto })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.getByRole('menuitem', { name: words.blocks.callout }).press('Enter')
  await expectSaved(page, id, '하나 callout(둘)')
  await page.keyboard.press('ControlOrMeta+Alt+0')
  await expectSaved(page, id, '하나 둘')
})

test('빈 줄은 무엇을 쓸 자리인지 옅은 글로 알리고, 글을 쓰면 사라진다', async ({ page }) => {
  await open(page, paragraph('하나'), paragraph(''))
  const hint = () =>
    page.locator('.empty-line').evaluateAll((lines) => lines.map((each) => getComputedStyle(each, '::before').content.split(' / ')[0]))
  await body(page).locator(':scope > p').last().click()
  await expect.poll(hint).toEqual([`"${words.linePlaceholder}"`])
  await page.keyboard.type('# ')
  await expect.poll(hint).toEqual([`"${words.blocks.heading1}"`])
  await page.keyboard.press('Backspace')
  await page.keyboard.type('- ')
  await expect.poll(hint).toEqual([`"${words.listPlaceholder}"`])
  await page.keyboard.type('글')
  await expect.poll(hint).toEqual([])
})

test('하위 항목이 있는 목록을 여러 개 골라 옮겨도 하위 항목까지 같이 간다', async ({ page }) => {
  const id = await open(page, paragraph('하나'), list(item('가'), item('나', list(item('나의 안')))), paragraph('끝'))
  await line(page, '가').click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('ControlOrMeta+Shift+ArrowUp')
  await expectSaved(page, id, 'bulletList(listItem(가),listItem(나,bulletList(listItem(나의 안)))) 하나 끝')
  await page.keyboard.press('ControlOrMeta+Shift+ArrowDown')
  await page.keyboard.press('ControlOrMeta+Shift+ArrowDown')
  await expectSaved(page, id, '하나 끝 bulletList(listItem(가),listItem(나,bulletList(listItem(나의 안))))')
})

test('글 바로 옆의 여백에서도 끌면 블록이, 누르면 그 줄 끝의 커서가 잡힌다', async ({ page }) => {
  const long = (name: string) => paragraph(`${name} ${'서버를 다시 띄웠는데도 휴대폰은 로그인된 채였다. '.repeat(4)}`)
  await open(page, long('하나'), long('둘'), paragraph('셋'))
  const first = (await page.locator('.tiptap > p').first().boundingBox())!
  const second = (await page.locator('.tiptap > p').nth(1).boundingBox())!
  const beside = first.x + first.width + 10
  await page.mouse.move(beside, first.y + 3)
  await page.mouse.down()
  for (let step = 1; step <= 8; step += 1) {
    await page.mouse.move(beside - step * 30, first.y + 3 + ((second.y + 20 - first.y) * step) / 8)
    expect(await page.evaluate(() => getSelection()!.toString())).toBe('')
  }
  await page.mouse.up()
  await expect(chosen(page)).toHaveCount(2)
  const third = (await line(page, '셋').boundingBox())!
  await page.mouse.click(beside, third.y + 8)
  await expect(chosen(page)).toHaveCount(0)
  await page.keyboard.type('째')
  await expect(line(page, '셋째')).toBeVisible()
})

test.describe('휴대폰', () => {
  test.use({ viewport: { width: 412, height: 839 }, isMobile: true, hasTouch: true })

  test('줄을 누르면 손잡이가 나와 그대로 있고, 손잡이를 누르면 블록을 골라 메뉴를 연다', async ({ page }) => {
    await open(page, paragraph('첫 줄'), paragraph('둘째 줄'))
    await line(page, '둘째 줄').tap()
    await grip(page).tap()
    await expect(chosen(page)).toHaveText('둘째 줄')
    await expect(page.getByRole('menuitem', { name: words.blockMenu.delete })).toBeVisible()
  })
})
