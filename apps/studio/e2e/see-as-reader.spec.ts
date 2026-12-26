import { expect, test, type Locator } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import {
  createCategory,
  createPost,
  lens,
  logIn,
  openPublishWindow,
  paragraph,
  publishPost,
  readerPage,
  turnToMine,
  turnToReader,
  type Doc,
} from './studio.ts'

const publish = ko.postEdit.publish
const wide = { width: 1400, height: 900 }
const heading = (text: string): Doc => ({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text }] })

async function place(element: Locator) {
  const { x, y } = (await element.boundingBox())!
  return { x, y }
}

function expectSamePlace(one: { x: number; y: number }, other: { x: number; y: number }) {
  expect(Math.abs(one.x - other.x)).toBeLessThan(1)
  expect(Math.abs(one.y - other.y)).toBeLessThan(1)
}

test('발행하기 전의 독자 화면은 발행한 뒤 독자가 볼 글과 같고, 돌아오면 쓰던 자리에서 이어 쓴다', async ({ page }) => {
  await logIn(page)
  const parent = await createCategory(page, '독자가 볼 묶음')
  const category = await createCategory(page, '독자가 볼 갈래', parent)
  const id = await createPost(page, '미리 볼 글', [heading('첫 제목'), paragraph('마지막 문단')], category)
  await page.goto(`/admin/posts/${id}`)
  const body = page.getByRole('textbox', { name: ko.postEdit.body })
  await body.getByText('마지막 문단').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' 이어서')

  await page.keyboard.press('ControlOrMeta+.')
  const reader = await readerPage(page)
  await expect(page.locator('.reader-note')).toHaveText(ko.reader.private)
  await expect(reader.locator('article')).toContainText('마지막 문단 이어서')
  const seen = await reader.locator('article').innerText()
  await page.keyboard.press('ControlOrMeta+.')
  await expect(page.locator('.reader-frame')).toHaveCount(0)
  await expect(body).toBeFocused()

  await page.goto(await publishPost(page))
  await expect(page.locator('article .headline')).toBeVisible()
  const published = await page.locator('article').innerText()
  expect(published).toBe(seen)
  await page.goto(`/admin/posts/${id}`)
  await expect(body.locator('p').first()).toHaveText('마지막 문단 이어서')
})

test('뒤집어도 메뉴와 글 제목, 본문의 자리가 그대로이고 내린 만큼 그대로 내려가 있다', async ({ page }) => {
  await page.setViewportSize(wide)
  await logIn(page)
  const category = await createCategory(page, '제자리')
  const lines = Array.from({ length: 40 }, (_, n) => paragraph(`문단 ${n + 1}`))
  const long = '천천히 만드는 도구를 오래 쓰려면 처음에 무엇을 정하고 무엇을 비워 두어야 하는지에 대한 긴 기록'
  for (const [title, blocks] of [
    ['짧은 제목', lines],
    [long, [heading('하나'), ...lines, heading('둘')]],
  ] as const) {
    const id = await createPost(page, title, [...blocks], category)
    await page.goto(`/admin/posts/${id}`)
    const mine = page.locator('.sheet')
    await expect(mine.locator('.tiptap')).toBeVisible()
    const titleBefore = await place(mine.locator('.title'))
    const bodyBefore = await place(mine.getByText('문단 1', { exact: true }))
    const reader = await turnToReader(page)
    await expect(reader.locator('.post-title')).toBeVisible()
    expectSamePlace(await place(reader.locator('.post-title')), titleBefore)
    expectSamePlace(await place(reader.getByText('문단 1', { exact: true })), bodyBefore)
    expect((await reader.locator('.side').boundingBox())!.width).toBe(264)
    await turnToMine(page)
    await page.evaluate(() => window.scrollTo(0, 500))
    await turnToReader(page)
    expect(await reader.locator('html').evaluate((root) => root.scrollTop)).toBe(500)
    await turnToMine(page)
    expect(await page.evaluate(() => window.scrollY)).toBe(500)
  }
})

test('어느 쪽에서 메뉴를 접어도 두 화면이 같이 접히고, 글의 자리도 그대로다', async ({ page }) => {
  await page.setViewportSize(wide)
  await logIn(page)
  const id = await createPost(page, '접어도 제자리', [paragraph('본문')], await createCategory(page, '접는 메뉴'))
  await page.goto(`/admin/posts/${id}`)
  const mine = page.locator('.sheet .title')
  await expect(mine).toBeVisible()
  const fold = { name: ko.admin.closeSidebar }
  const unfold = { name: ko.admin.openSidebar }

  await page.getByRole('button', fold).click()
  const folded = await place(mine)
  const reader = await turnToReader(page)
  expectSamePlace(await place(reader.locator('.post-title')), folded)
  await reader.getByRole('button', unfold).click()
  const unfolded = await place(reader.locator('.post-title'))
  expect(unfolded.x).toBeGreaterThan(folded.x)

  await turnToMine(page)
  await expect(page.getByRole('button', fold)).toBeVisible()
  expectSamePlace(await place(mine), unfolded)

  const body = page.getByRole('textbox', { name: ko.postEdit.body })
  await body.click()
  await page.keyboard.press('ControlOrMeta+Backslash')
  await expect(page.getByRole('button', unfold)).toBeVisible()
  await expect(body).toBeFocused()
  await page.reload()
  await expect(page.getByRole('button', unfold)).toBeVisible()
})

test('발행하면 독자 화면으로 뒤집혀 주소를 알려 주고, 고치면 공개된 글과 고친 글을 바꿔 본다', async ({ page }) => {
  await logIn(page)
  const id = await createPost(page, '처음 제목', [paragraph('본문')], await createCategory(page, '발행 결과'))
  await page.goto(`/admin/posts/${id}`)
  const window = await openPublishWindow(page, publish.private)
  await window.getByRole('button', { name: publish.private, exact: true }).click()
  const note = page.locator('.reader-note')
  await expect(note.getByRole('status')).toHaveText(ko.reader.done)
  await expect(note.locator('.address-link')).toHaveAttribute('href', /\/posts\/\d+$/)
  let reader = await readerPage(page)
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('처음 제목')
  await openPublishWindow(page, publish.public)
  await expect(window).toHaveCount(0)
  await expect(page.getByRole('dialog')).toContainText(publish.settled)
  await page.keyboard.press('Escape')
  await turnToMine(page)

  await page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true }).fill('고친 제목')
  reader = await turnToReader(page)
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('처음 제목')
  await note.getByRole('button', { name: ko.reader.edited, exact: true }).click()
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('고친 제목')
  await note.getByRole('button', { name: ko.reader.published, exact: true }).click()
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('처음 제목')
})

test('독자 화면에서 블로그를 돌아다니면 돌아왔을 때 그 글과 그 목록이 열리고, 뒤로 가기도 한 번에 한 곳씩 간다', async ({
  page,
}) => {
  await page.setViewportSize(wide)
  await logIn(page)
  const category = await createCategory(page, '돌아다닐 곳')
  const link = { type: 'link', attrs: { href: 'https://example.com/away' } }
  const away = { type: 'paragraph', content: [{ type: 'text', text: '밖으로 가는 링크', marks: [link] }] }
  const id = await createPost(page, '돌아다니다 볼 글', [away], category)
  await page.goto(`/admin/posts/${id}`)
  await publishPost(page)
  await page.context().route('https://example.com/**', (route) => route.fulfill({ body: '밖' }))

  await page.goto('/admin/home')
  const reader = await turnToReader(page)
  await reader.getByRole('main').getByRole('link', { name: /돌아다니다 볼 글/ }).click()
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}\\?.*reader=true`))
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('돌아다니다 볼 글')
  const [opened] = await Promise.all([
    page.context().waitForEvent('page'),
    reader.getByRole('link', { name: '밖으로 가는 링크' }).click(),
  ])
  await opened.close()

  await reader.getByRole('navigation', { name: '카테고리' }).getByRole('link', { name: /돌아다닐 곳/ }).click()
  await expect(page).toHaveURL(new RegExp(`category=${category}`))
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('돌아다닐 곳')
  await page.goBack()
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('돌아다니다 볼 글')
  await turnToMine(page)
  await expect(page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true })).toHaveValue('돌아다니다 볼 글')
  await page.goBack()
  await expect(page).toHaveURL(/\/admin\/home/)
})

test('목록을 뒤집어도 제목과 정렬, 보기, 첫 글의 자리가 화면 크기와 상관없이 그대로다', async ({ page }) => {
  await logIn(page)
  const parent = await createCategory(page, '자리 묶음')
  const category = await createCategory(page, '자리 갈래', parent)
  await page.goto(`/admin/posts/${await createPost(page, '자리를 재는 글', [paragraph('본문')], category)}`)
  await publishPost(page)
  for (const width of [1400, 1100, 768, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(`/admin/posts?category=${category}`)
    const mine = page.locator('.posts')
    await expect(mine.locator('.rows li').first()).toBeVisible()
    const before = await Promise.all(['h1', '.sort', '.layouts', '.rows li'].map((part) => place(mine.locator(part).first())))
    const reader = await turnToReader(page)
    await expect(reader.locator('.post-item').first()).toBeVisible()
    const after = await Promise.all(
      ['h1', '.sort', '.view-switch', '.post-item'].map((part) => place(reader.locator(part).first())),
    )
    for (const [n, spot] of before.entries()) expectSamePlace(spot, after[n]!)
  }
})

test('목록에서 고른 보기와 정렬은 뒤집어도 이어지고, 독자 화면에서 바꾼 것도 돌아와서 그대로다', async ({ page }) => {
  await logIn(page)
  const category = await createCategory(page, '보기와 정렬을 바꿀 곳')
  await page.goto(`/admin/posts/${await createPost(page, '이어지는 글', [paragraph('본문')], category)}`)
  await publishPost(page)
  await page.goto(`/admin/posts?category=${category}`)
  await page.getByRole('button', { name: ko.posts.newest }).click()
  await page.getByRole('button', { name: ko.posts.grid }).click()
  const reader = await turnToReader(page)
  await expect(reader.locator('html')).toHaveAttribute('data-post-view', 'card')
  await expect(reader.locator('.sort')).toHaveText(ko.posts.oldest)

  await reader.locator('.sort').click()
  await expect(reader.locator('.sort')).toHaveText(ko.posts.newest)
  await reader.getByRole('link', { name: '리스트로 보기' }).click()
  await turnToMine(page)
  await expect(page.getByRole('button', { name: ko.posts.newest })).toBeVisible()
  await expect(page.getByRole('button', { name: ko.posts.list })).toHaveAttribute('aria-pressed', 'true')
})

test('독자 화면 안에 초점이 있어도 단축키로 내 글을 찾는다', async ({ page }) => {
  await page.setViewportSize(wide)
  await logIn(page)
  await page.goto('/admin/posts')
  const reader = await turnToReader(page)
  await reader.getByRole('heading', { level: 1 }).click()
  await page.keyboard.press('ControlOrMeta+k')
  await expect(page.getByRole('dialog', { name: ko.posts.search.title })).toBeVisible()
})

test('독자에게 없는 카테고리에서 뒤집으면 전체 글을 보이고 까닭을 알린다', async ({ page }) => {
  await logIn(page)
  const category = await createCategory(page, '아직 빈 곳')
  await createPost(page, '나만 보는 글', [paragraph('본문')], category)
  await page.goto(`/admin/posts?category=${category}`)
  const reader = await turnToReader(page)
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('전체 글')
  await expect(reader.getByText('나만 보는 글')).toHaveCount(0)
  await expect(page.locator('.reader-note')).toHaveText(ko.reader.emptyCategory.replace('{{name}}', '아직 빈 곳'))
})

test('휴대폰에서는 관리 화면의 메뉴 단추가 독자의 메뉴를 연다', async ({ page }) => {
  await logIn(page)
  await page.goto('/admin/home')
  const reader = await turnToReader(page)
  await page.getByRole('button', { name: ko.admin.openSidebar }).click()
  await expect(reader.locator('html')).toHaveAttribute('data-drawer', 'open')
  await expect(page.getByRole('complementary', { name: ko.admin.sidebar })).toHaveCount(0)
})

test('미리보기를 받지 못하면 알리고 쓰던 화면으로 돌아온다', async ({ page }) => {
  await logIn(page)
  const id = await createPost(page, '받지 못할 글', [paragraph('본문')])
  await page.goto(`/admin/posts/${id}`)
  await page.route('**/api/posts/*/preview', (route) => route.abort())
  await lens(page, ko.reader.reader).click()
  await expect(page.locator('.toast')).toBeVisible()
  await expect(lens(page, ko.reader.mine)).toHaveAttribute('aria-pressed', 'true')
  await page.unroute('**/api/posts/*/preview')
  await expect((await turnToReader(page)).getByRole('heading', { level: 1 })).toHaveText('받지 못할 글')
})
