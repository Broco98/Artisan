import { devices, expect, test, type CDPSession, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createPost, logIn, paragraph, savedBlocks, type Doc } from './studio.ts'

const { blocks, slash } = ko.postEdit
const body = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.body })
const menu = (page: Page) => page.getByRole('listbox')
const choice = (page: Page, name: string) => menu(page).getByRole('option', { name, exact: true })
const chosen = (page: Page) => menu(page).getByRole('option', { selected: true })

const TYPING_UNDONE_SEPARATELY = 600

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
  const id = await createPost(page, '슬래시 메뉴', content)
  await page.goto(`/admin/posts/${id}`)
  await expect(body(page)).toBeVisible()
  return id
}

async function openEmptyLine(page: Page): Promise<string> {
  const id = await open(page, paragraph(''))
  await body(page).click()
  await expect(body(page)).toBeFocused()
  return id
}

async function expectSaved(page: Page, id: string, ...lines: string[]) {
  const words = ({ text = '', content = [] }: Doc): string => text + content.map(words).join('')
  await expect
    .poll(async () => (await savedBlocks(page, id)).map((block) => `${block.type}:${words(block)}`))
    .toEqual(lines)
}

const hintShown = (page: Page) =>
  body(page).evaluate(
    (element, hint) =>
      [...element.querySelectorAll('*')].some((node) => getComputedStyle(node, '::after').content.includes(hint)),
    slash.search,
  )

const expectHint = (page: Page, shown: boolean) => expect.poll(() => hintShown(page)).toBe(shown)

interface HeldByBody {
  editor: {
    state: { selection: { $from: { parentOffset: number } } }
    commands: { focus: (at: 'start') => boolean }
  }
}

const caret = (page: Page) =>
  body(page).evaluate((element) => (element as unknown as HeldByBody).editor.state.selection.$from.parentOffset)

async function writeFromStart(page: Page) {
  await body(page).evaluate((element) => (element as unknown as HeldByBody).editor.commands.focus('start'))
  await expect(body(page)).toBeFocused()
}

async function moveCaret(page: Page, key: 'ArrowLeft' | 'ArrowRight', to: number) {
  await page.keyboard.press(key)
  await expect.poll(() => caret(page)).toBe(to)
}

const koreanKeyboard = (page: Page) => page.context().newCDPSession(page)

const compose = (keyboard: CDPSession, text: string) =>
  keyboard.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })

const finish = (keyboard: CDPSession, text: string) => keyboard.send('Input.insertText', { text })

async function write(keyboard: CDPSession, ...steps: string[]) {
  for (const step of steps) await compose(keyboard, step)
  await finish(keyboard, steps.at(-1)!)
}

async function pressEnterEndingComposition(page: Page, keyboard: CDPSession, composing: string) {
  const heldByKeyboard = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229 }
  await keyboard.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...heldByKeyboard })
  await finish(keyboard, composing)
  await page.keyboard.press('Enter')
}

function behaves() {
  test('글자를 조합하는 동안에도 안내 문구가 사라지고 찾던 블록이 계속 보인다', async ({ page }) => {
    await openEmptyLine(page)
    const keyboard = await koreanKeyboard(page)
    await page.keyboard.type('/')
    await expectHint(page, true)
    for (const composing of ['ㅋ', '코', '콜']) {
      await compose(keyboard, composing)
      await expect(body(page)).toHaveText(`/${composing}`)
      await expectHint(page, false)
      await expect(choice(page, blocks.callout)).toBeVisible()
    }
    await finish(keyboard, '콜')
    for (const composing of ['ㅇ', '아', '앙']) {
      await compose(keyboard, composing)
      await expect(body(page)).toHaveText(`/콜${composing}`)
      await expect(menu(page).getByRole('option')).toHaveText([blocks.callout])
      await expectHint(page, false)
    }
    await compose(keyboard, '아')
    await finish(keyboard, '아')
    await write(keyboard, '우', '웃')
    await expect(body(page)).toHaveText('/콜아웃')
    await expect(menu(page).getByRole('option')).toHaveText([blocks.callout])
  })

  test('다음 글자의 첫소리가 앞 글자의 받침으로 붙어 있는 동안에도 찾던 블록이 계속 보인다', async ({ page }) => {
    await openEmptyLine(page)
    const keyboard = await koreanKeyboard(page)
    await page.keyboard.type('/')
    for (const composing of ['ㄱ', '그', '글', '긂']) {
      await compose(keyboard, composing)
      await expect(body(page)).toHaveText(`/${composing}`)
      await expect(choice(page, blocks.bulletList)).toBeVisible()
    }
  })

  test('조합하던 글자를 모두 지우면 안내 문구와 전체 목록이 돌아온다', async ({ page }) => {
    await openEmptyLine(page)
    const keyboard = await koreanKeyboard(page)
    await page.keyboard.type('/')
    await compose(keyboard, 'ㅋ')
    await expectHint(page, false)
    await compose(keyboard, '')
    await expect(body(page)).toHaveText('/')
    await expectHint(page, true)
    await expect(choice(page, blocks.table)).toBeVisible()
  })

  test('커서를 검색어 안에서 좌우로 옮겨도 찾은 블록이 그대로 있고, 어디서 골라도 검색어가 남지 않는다', async ({ page }) => {
    const id = await openEmptyLine(page)
    const keyboard = await koreanKeyboard(page)
    await page.keyboard.type('/')
    await write(keyboard, 'ㅋ', '코', '콜')
    await expect(menu(page).getByRole('option')).toHaveText([blocks.callout])
    await moveCaret(page, 'ArrowLeft', 1)
    await expect(menu(page).getByRole('option')).toHaveText([blocks.callout])
    await expectHint(page, false)
    await moveCaret(page, 'ArrowRight', 2)
    await expect(menu(page).getByRole('option')).toHaveText([blocks.callout])
    await moveCaret(page, 'ArrowLeft', 1)
    await page.keyboard.press('Enter')
    await expect(menu(page)).toHaveCount(0)
    await page.keyboard.type('note')
    await expect(body(page).locator('aside[data-callout]')).toHaveText('note')
    await expectSaved(page, id, 'callout:note', 'paragraph:')
  })

  test('띄어 쓴 검색어의 가운데로 가도 고르던 항목이 바뀌지 않고, 거기서 친 글자도 검색어에 든다', async ({ page }) => {
    const id = await openEmptyLine(page)
    await page.keyboard.type('/제목 ')
    await page.keyboard.press('ArrowDown')
    await expect(chosen(page)).toHaveText(new RegExp(blocks.heading2))
    await moveCaret(page, 'ArrowLeft', 3)
    await moveCaret(page, 'ArrowLeft', 2)
    await expect(chosen(page)).toHaveText(new RegExp(blocks.heading2))
    await moveCaret(page, 'ArrowRight', 3)
    await page.keyboard.type('3')
    await expect(menu(page).getByRole('option')).toHaveCount(1)
    await expect(chosen(page)).toHaveText(new RegExp(blocks.heading3))
    await page.keyboard.press('Enter')
    await page.keyboard.type('three')
    await expect(body(page).locator('h3')).toHaveText('three')
    await expectSaved(page, id, 'heading:three', 'paragraph:')
  })

  for (const [name, choose] of [
    ['Enter로', pressEnterEndingComposition],
    ['눌러서', (page: Page) => choice(page, blocks.callout).click()],
  ] as const) {
    test(`조합 중에 ${name} 골라도 조합하던 글자가 남지 않는다`, async ({ page }) => {
      const id = await openEmptyLine(page)
      const keyboard = await koreanKeyboard(page)
      await page.keyboard.type('/')
      await compose(keyboard, 'ㅋ')
      await compose(keyboard, '콜')
      await expect(menu(page).getByRole('option')).toHaveText([blocks.callout])
      await choose(page, keyboard, '콜')
      await expect(menu(page)).toHaveCount(0)
      await expect(body(page).locator('aside[data-callout]')).toHaveText('')
      await write(keyboard, 'ㅁ', '마', '말')
      await expect(body(page).locator('aside[data-callout]')).toHaveText('말')
      await expectSaved(page, id, 'callout:말', 'paragraph:')
    })
  }

  test('커서가 / 앞이나 다른 줄로 떠나면 메뉴가 닫히고, 돌아와도 다시 열리지 않는다', async ({ page }) => {
    const id = await open(page, paragraph('다른 줄'), paragraph(''))
    await body(page).locator(':scope > p').last().click()
    await page.keyboard.type('/표')
    await expect(choice(page, blocks.table)).toBeVisible()
    await moveCaret(page, 'ArrowLeft', 1)
    await expect(choice(page, blocks.table)).toBeVisible()
    await moveCaret(page, 'ArrowLeft', 0)
    await expect(menu(page)).toHaveCount(0)
    await moveCaret(page, 'ArrowRight', 1)
    await moveCaret(page, 'ArrowRight', 2)
    await expect(menu(page)).toHaveCount(0)

    await page.keyboard.press('Backspace')
    await page.keyboard.press('Backspace')
    await expect(body(page)).toHaveText('다른 줄')
    await page.keyboard.type('/표')
    await expect(choice(page, blocks.table)).toBeVisible()
    await body(page).getByText('다른 줄').click()
    await expect(menu(page)).toHaveCount(0)
    await body(page).getByText('/표').click()
    await expect.poll(() => caret(page)).toBeGreaterThan(0)
    await expect(menu(page)).toHaveCount(0)
    await expectSaved(page, id, 'paragraph:다른 줄', 'paragraph:/표')
  })

  test('제목 칸을 눌렀다 돌아와 이어 써도 닫힌 메뉴는 닫힌 채다', async ({ page }) => {
    await openEmptyLine(page)
    await page.keyboard.type('/')
    await expect(menu(page)).toBeVisible()
    await page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true }).click()
    await expect(menu(page)).toHaveCount(0)
    await body(page).getByText('/').click()
    await expect(body(page)).toBeFocused()
    await page.keyboard.type('h1')
    await expect(body(page)).toContainText('h1')
    await expect(menu(page)).toHaveCount(0)
  })

  test('쓰던 줄 맨 앞에 /를 치면 뒤의 글은 검색어가 아니고, 블록을 골라도 그 글이 남는다', async ({ page }) => {
    const id = await open(page, paragraph('기존 글'))
    await writeFromStart(page)
    await page.keyboard.type('/')
    await expect(choice(page, blocks.table)).toBeVisible()
    await page.keyboard.type('h2')
    await expect(menu(page).getByRole('option')).toHaveCount(1)
    await moveCaret(page, 'ArrowLeft', 2)
    await page.keyboard.press('Enter')
    await expect(body(page).locator('h2')).toHaveText('기존 글')
    await expectSaved(page, id, 'heading:기존 글', 'paragraph:')
  })

  test('Esc로 닫은 뒤에는 이어 쳐도 열리지 않고 Enter는 줄을 나눈다', async ({ page }) => {
    const id = await openEmptyLine(page)
    const keyboard = await koreanKeyboard(page)
    await page.keyboard.type('/')
    await expect(menu(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu(page)).toHaveCount(0)
    await write(keyboard, 'ㅍ', '표')
    await expect(body(page)).toHaveText('/표')
    await moveCaret(page, 'ArrowLeft', 1)
    await moveCaret(page, 'ArrowRight', 2)
    await expect(menu(page)).toHaveCount(0)
    await page.keyboard.press('Enter')
    await page.keyboard.type('next')
    await expectSaved(page, id, 'paragraph:/표', 'paragraph:next')
  })

  test('Backspace로 검색어를 지우면 전체 목록으로, /까지 지우면 닫히고, 다시 /를 치면 열린다', async ({ page }) => {
    await openEmptyLine(page)
    await page.keyboard.type('/표')
    await expect(menu(page).getByRole('option')).toHaveCount(1)
    await page.keyboard.press('Backspace')
    await expect(body(page)).toHaveText('/')
    await expect(choice(page, blocks.callout)).toBeVisible()
    await expectHint(page, true)
    await page.keyboard.press('Backspace')
    await expect(body(page)).toHaveText('')
    await expect(menu(page)).toHaveCount(0)
    await expectHint(page, false)
    await page.keyboard.type('/')
    await expect(menu(page)).toBeVisible()
  })

  test('맞는 블록이 없거나 / 바로 뒤에 빈칸을 치면 메뉴가 숨고 Enter는 줄을 나눈다', async ({ page }) => {
    const id = await openEmptyLine(page)
    const keyboard = await koreanKeyboard(page)
    await page.keyboard.type('/')
    await write(keyboard, 'ㅎ', '하', '핳')
    await expect(menu(page)).toHaveCount(0)
    await moveCaret(page, 'ArrowLeft', 1)
    await expect(menu(page)).toHaveCount(0)
    await moveCaret(page, 'ArrowRight', 2)
    await page.keyboard.press('Enter')
    await page.keyboard.type('/ ')
    await expect(menu(page)).toHaveCount(0)
    await expectHint(page, false)
    await page.keyboard.press('Enter')
    await page.keyboard.type('next')
    await expectSaved(page, id, 'paragraph:/핳', 'paragraph:/ ', 'paragraph:next')
  })

  test('블록을 고른 것을 실행 취소하면 친 글자만 돌아오고 메뉴는 다시 열리지 않는다', async ({ page }) => {
    const id = await openEmptyLine(page)
    await page.keyboard.type('/표')
    await expect(choice(page, blocks.table)).toBeVisible()
    await page.waitForTimeout(TYPING_UNDONE_SEPARATELY)
    await page.keyboard.press('Enter')
    await expect(body(page).locator('table')).toBeVisible()
    await page.keyboard.press('ControlOrMeta+z')
    await expect(body(page).locator('table')).toHaveCount(0)
    await expect(body(page)).toHaveText('/표')
    await expect(menu(page)).toHaveCount(0)
    await page.keyboard.press('Enter')
    await expectSaved(page, id, 'paragraph:/표', 'paragraph:')
  })

  test('붙여 넣은 /, 이미 있던 /, 코드 블록 안의 /는 메뉴를 열지 않는다', async ({ page }) => {
    await open(page, paragraph('/표'), { type: 'codeBlock' }, paragraph(''))
    await body(page).getByText('/표').click()
    await expect.poll(() => caret(page)).toBeGreaterThan(0)
    await expect(menu(page)).toHaveCount(0)

    await body(page).locator('pre').click()
    await page.keyboard.type('/')
    await expect(body(page).locator('pre')).toContainText('/')
    await expect(menu(page)).toHaveCount(0)

    await body(page).locator(':scope > p').last().click()
    await body(page).evaluate((element) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', '/표')
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
    })
    await expect(body(page).locator(':scope > p')).toHaveText(['/표', '/표'])
    await expect(menu(page)).toHaveCount(0)
  })
}

test.describe('휴대폰에서', behaves)

test.describe('컴퓨터에서', () => {
  const { userAgent } = devices['Desktop Chrome']
  test.use({ userAgent, viewport: { width: 1400, height: 900 }, isMobile: false, hasTouch: false })
  behaves()
})
