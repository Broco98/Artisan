import { expect, test, type Locator, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createCategory, createPost, logIn, openPublishWindow, paragraph, type Doc } from './studio.ts'

const language = (page: Page) => page.getByRole('combobox', { name: ko.postEdit.code.language })
const search = (page: Page) => page.getByPlaceholder(ko.common.search, { exact: true })
const editorBody = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.body })
const code: Doc = { type: 'codeBlock', attrs: { language: 'rust' }, content: [{ type: 'text', text: 'let x = 1;' }] }

async function openPostWith(page: Page, content: Doc[]) {
  await logIn(page)
  const id = await createPost(page, '고르기 상자', content)
  await page.goto(`/admin/posts/${id}`)
  await expect(editorBody(page)).toBeVisible()
}

async function middleOf(target: Locator): Promise<number> {
  const box = (await target.boundingBox())!
  return box.y + box.height / 2
}

test.describe('마우스와 자판을 쓰는 컴퓨터에서', () => {
  test.use({ viewport: { width: 1280, height: 640 }, isMobile: false, hasTouch: false })

  test('고르기 상자는 고른 것에서 열리고, 찾아서 고르면 단추로 초점이 돌아온다', async ({ page }) => {
    await openPostWith(page, [code])
    await language(page).click()
    await expect(page.getByRole('option', { name: 'rust', exact: true })).toBeInViewport()
    await expect(search(page)).toBeFocused()
    await page.keyboard.type('없는 언어')
    await expect(page.getByText(ko.common.nothingFound)).toBeVisible()
    await search(page).fill('pyth')
    await expect(page.getByRole('option')).toHaveCount(1)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await expect(language(page)).toHaveText('python')
    await expect(language(page)).toBeFocused()
  })

  test('/ 메뉴는 화면 아래쪽에서 열어도 넓은 쪽으로 열려 화면 안에 온전히 들어온다', async ({ page }) => {
    await openPostWith(page, [...Array.from({ length: 6 }, (_, at) => paragraph(`${at + 1}번째 줄`)), paragraph('')])
    await editorBody(page).locator(':scope > p').last().click()
    await page.keyboard.type('/')
    const list = page.getByRole('listbox')
    await expect(list).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: ko.postEdit.slash.close })).toBeInViewport({ ratio: 1 })
    expect((await list.boundingBox())!.height).toBeGreaterThan(300)
  })

  test('블록 옆의 단추는 블록 모양과 상관없이 첫 줄의 한가운데에 선다', async ({ page }) => {
    const heading: Doc = { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: '큰 제목' }] }
    const callout: Doc = { type: 'callout', content: [paragraph('눈에 띄는 말')] }
    await openPostWith(page, [paragraph('보통 줄'), heading, callout])
    const add = page.getByRole('button', { name: ko.postEdit.addBelow, exact: true })
    for (const text of ['보통 줄', '큰 제목', '눈에 띄는 말']) {
      const line = editorBody(page).getByText(text)
      await line.hover()
      await expect.poll(async () => Math.abs((await middleOf(add)) - (await middleOf(line))), text).toBeLessThan(2)
    }
  })
})

test('발행 창 안에서도 고르기 상자를 밀어 끝까지 보고, Escape는 고르기 상자만 닫는다', async ({ page }) => {
  await logIn(page)
  for (let at = 1; at <= 14; at += 1) await createCategory(page, `긴 목록 ${at}`)
  const id = await createPost(page, '창 안에서 고르기', [paragraph('본문')])
  await page.goto(`/admin/posts/${id}`)
  const window = await openPublishWindow(page, ko.postEdit.publish.private)
  await window.getByRole('combobox', { name: ko.postEdit.category.label }).click()
  const last = page.getByRole('option').last()
  await last.scrollIntoViewIfNeeded()
  await expect(last).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(window).toBeVisible()
})

test('카테고리를 고르다가 없으면 그 자리에서 만들어 글에 지정한다', async ({ page }) => {
  await logIn(page)
  await createCategory(page, '이미 있는 이름')
  const id = await createPost(page, '고르면서 만들기', [paragraph('본문')])
  await page.goto(`/admin/posts/${id}`)
  const window = await openPublishWindow(page, ko.postEdit.publish.private)
  const category = window.getByRole('combobox', { name: ko.postEdit.category.label })
  await expect(window.getByRole('button', { name: ko.categories.new })).toHaveCount(0)
  await category.click()
  await page.getByPlaceholder(ko.postEdit.category.search).fill('찾다가/만든 것')
  await page.keyboard.press('Enter')
  await expect(page.locator('.picker-problem')).toHaveText(ko.categories.slashInName)
  await page.getByPlaceholder(ko.postEdit.category.search).fill('찾다가 만든 것')
  await expect(page.getByRole('option')).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(category).toHaveText('찾다가 만든 것')

  await category.click()
  await page.getByRole('button', { name: ko.categories.new, exact: true }).click()
  const name = page.getByRole('combobox', { name: ko.categories.newLabel })
  await expect(name).toBeFocused()
  await name.fill('이미 있는 이름')
  await page.getByRole('button', { name: '‘이미 있는 이름’ 만들기' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await name.fill('눌러서 만든 것')
  await page.getByRole('button', { name: '‘눌러서 만든 것’ 만들기' }).click()
  await expect(category).toHaveText('눌러서 만든 것')
  await expect(window).toBeVisible()
})
