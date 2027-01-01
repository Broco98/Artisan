import { expect, test, type Locator, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { textContrast } from './contrast.ts'
import {
  backToWorkroom,
  createCategory,
  createPost,
  logIn,
  openPublishWindow,
  paragraph,
  publishPost,
  readerButton,
  readerPage,
  readerView,
  seeAsReader,
  seeBlog,
  type Doc,
} from './studio.ts'

const publish = ko.postEdit.publish
const wide = { width: 1440, height: 900 }
const heading = (text: string): Doc => ({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text }] })
const linked = (text: string, href: string): Doc => ({
  type: 'paragraph',
  content: [{ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] }],
})

const bodyOf = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.body })
const titleOf = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true })
const wordsOf = (page: Page) => readerView(page).getByRole('status')
const addressOf = (page: Page) => readerView(page).locator('.blog-address')

async function publicPost(page: Page, title: string, blocks: Doc[], category?: string) {
  const id = await createPost(page, title, blocks, category ?? (await createCategory(page, `${title}의 자리`)))
  await page.goto(`/admin/posts/${id}`)
  const address = await publishPost(page)
  return { id, path: new URL(address).pathname }
}

const scrolledTo = (page: Page) => page.evaluate(() => window.scrollY)

async function settledScroll(page: Page) {
  let before = -1
  await expect
    .poll(
      async () => {
        const now = await scrolledTo(page)
        const still = now === before
        before = now
        return still
      },
      { intervals: [200] },
    )
    .toBe(true)
  return before
}

async function box(element: Locator) {
  return (await element.boundingBox())!
}

test('발행하기 전의 독자 화면은 발행한 뒤 독자가 볼 글과 같고, 돌아오면 쓰던 자리에서 이어 쓴다', async ({ page }) => {
  await logIn(page)
  const parent = await createCategory(page, '독자가 볼 묶음')
  const category = await createCategory(page, '독자가 볼 갈래', parent)
  const id = await createPost(page, '미리 볼 글', [heading('첫 제목'), paragraph('마지막 문단')], category)
  await page.goto(`/admin/posts/${id}`)
  const body = bodyOf(page)
  await body.getByText('마지막 문단').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' 이어서')

  await page.keyboard.press('ControlOrMeta+.')
  const reader = await readerPage(page)
  await expect(wordsOf(page)).toHaveText(ko.reader.private)
  await expect(addressOf(page)).toHaveCount(0)
  await expect(reader.locator('article')).toContainText('마지막 문단 이어서')
  const seen = await reader.locator('article').innerText()
  await page.keyboard.press('ControlOrMeta+.')
  await expect(readerView(page)).toHaveCount(0)
  await expect(body).toBeFocused()

  await page.goto(await publishPost(page))
  await expect(page.locator('article .headline')).toBeVisible()
  const published = await page.locator('article').innerText()
  expect(published).toBe(seen)
  await page.goto(`/admin/posts/${id}`)
  await expect(body.locator('p').first()).toHaveText('마지막 문단 이어서')
})

test('발행하면 공개된 글을 덧씌워 주소를 알려 주고, 고치면 공개된 글과 고친 글을 바꿔 본다', async ({ page }) => {
  await logIn(page)
  const id = await createPost(page, '처음 제목', [paragraph('본문')], await createCategory(page, '발행 결과'))
  await page.goto(`/admin/posts/${id}`)
  const window = await openPublishWindow(page, publish.private)
  await window.getByRole('button', { name: publish.private, exact: true }).click()
  const reader = await readerPage(page)
  await expect(wordsOf(page)).toHaveText(ko.reader.done)
  await expect(addressOf(page)).toHaveAttribute('href', /\/posts\/\d+$/)
  await expect(readerView(page).getByRole('button', { name: publish.copy })).toBeVisible()
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('처음 제목')
  await backToWorkroom(page)

  await readerButton(page).click()
  await readerPage(page)
  await expect(wordsOf(page)).toHaveText(ko.reader.seesPublished)
  await expect(readerView(page).getByRole('button', { name: publish.copy })).toHaveCount(0)
  await backToWorkroom(page)

  await titleOf(page).fill('고친 제목')
  await seeAsReader(page)
  const choice = readerView(page).getByRole('group', { name: ko.reader.choice })
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('처음 제목')
  await expect(choice.getByRole('button', { name: ko.reader.published })).toHaveAttribute('aria-pressed', 'true')
  await choice.getByRole('button', { name: ko.reader.edited, exact: true }).click()
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('고친 제목')
  await expect(wordsOf(page)).toHaveText(ko.reader.seesEdited)
  await choice.getByRole('button', { name: ko.reader.published, exact: true }).click()
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('처음 제목')
})

test('작업실에서 블로그를 열어 돌아다니다 닫으면 쓰던 글자리, 고른 글자, 실행 취소, 내린 만큼이 그대로다', async ({
  page,
}) => {
  await page.setViewportSize(wide)
  await logIn(page)
  const category = await createCategory(page, '돌아다닐 곳')
  const roaming = await publicPost(page, '돌아다니다 볼 글', [paragraph('공개한 본문')], category)
  const lines = Array.from({ length: 60 }, (_, n) => paragraph(`문단 ${n + 1}`))
  await page.goto(`/admin/posts/${await createPost(page, '쓰던 글', lines, category)}`)
  const body = bodyOf(page)
  await body.getByText('문단 40', { exact: true }).click()
  await page.keyboard.press('End')
  await page.keyboard.type(' 이어서')
  await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Shift+ArrowLeft')
  const top = await settledScroll(page)
  expect(top).toBeGreaterThan(300)
  const workroom = page.url()

  const reader = await seeBlog(page)
  const blogMenu = reader.getByRole('complementary', { name: '사이드바' })
  await expect(wordsOf(page)).toHaveText(ko.reader.blog)
  await expect(addressOf(page)).toHaveText(/\/$/)
  await reader.getByRole('main').getByRole('link', { name: /돌아다니다 볼 글/ }).click()
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('돌아다니다 볼 글')
  await expect(addressOf(page)).toHaveAttribute('href', new RegExp(`${roaming.path}$`))
  await reader.getByRole('navigation', { name: '카테고리' }).getByRole('link', { name: /돌아다닐 곳/ }).click()
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('돌아다닐 곳')
  await reader.locator('.sort').click()
  await expect(reader.locator('.sort')).toHaveText('오래된순')
  await reader.getByRole('link', { name: '카드로 보기' }).click()
  await expect(reader.locator('html')).toHaveAttribute('data-post-view', 'card')
  await blogMenu.getByRole('link', { name: /전체 글/ }).click()
  await reader.getByRole('searchbox', { name: '글 검색' }).fill('공개한 본문')
  await page.keyboard.press('Enter')
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('검색 결과')
  await expect(reader.locator('.post-item')).toHaveCount(1)
  expect(new URL(page.url()).pathname).toBe(new URL(workroom).pathname)

  await wordsOf(page).hover()
  await page.mouse.wheel(0, 600)
  expect(await settledScroll(page)).toBe(top)
  await backToWorkroom(page)
  expect(page.url()).toBe(workroom)
  expect(await settledScroll(page)).toBe(top)
  await expect(body).toBeFocused()
  await page.keyboard.type('간다')
  await expect(body.getByText('문단 40 이간다', { exact: true })).toBeVisible()
  await page.keyboard.press('ControlOrMeta+z')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(body.getByText('문단 40', { exact: true })).toBeVisible()
})

test('독자 화면은 안에서 여러 번 옮겨 다녔어도 뒤로 가기 한 번에 닫히고, 새로고침해도 열려 있다', async ({ page }) => {
  await page.setViewportSize(wide)
  await logIn(page)
  await publicPost(page, '뒤로 가기 전에 볼 글', [heading('하나'), paragraph('본문'), heading('둘')])
  await page.goto('/admin/trash')
  await page.goto('/admin/posts?grid=true')
  await expect(page.locator('.cards li').first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 120))
  const top = await settledScroll(page)

  const reader = await seeBlog(page)
  await reader.getByRole('main').getByRole('link', { name: /뒤로 가기 전에 볼 글/ }).click()
  await expect(reader.getByRole('heading', { level: 1, name: '뒤로 가기 전에 볼 글' })).toBeVisible()
  await reader.getByRole('navigation', { name: '차례' }).getByRole('link', { name: '둘' }).click()
  await reader.getByRole('link', { name: '홈', exact: true }).click()
  await expect(reader.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('E2E 블로그')
  await page.goBack()
  await expect(readerView(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/admin\/posts\?grid=true$/)
  expect(await settledScroll(page)).toBe(top)

  await page.goForward()
  await readerPage(page)
  await page.reload()
  await readerPage(page)
  await expect(wordsOf(page)).toHaveText(ko.reader.blog)
  await page.goBack()
  await expect(readerView(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/admin\/posts\?grid=true$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/admin\/trash$/)

  await page.goto('/admin/posts?reader=blog')
  await readerPage(page)
  await backToWorkroom(page)
  await expect(page).toHaveURL(/\/admin\/posts$/)
})

test('초점이 블로그 안에 있어도 단축키로 닫고, 덧씌운 동안 작업실의 단축키는 듣지 않는다', async ({ page }) => {
  await page.setViewportSize(wide)
  await logIn(page)
  await page.goto('/admin/posts')
  const sidebar = page.locator('.side')
  await expect(sidebar).toBeVisible()

  await page.keyboard.press('ControlOrMeta+.')
  const reader = await readerPage(page)
  await expect(wordsOf(page)).toHaveText(ko.reader.blog)
  await expect(page.locator('.reader-frame')).toBeFocused()
  await expect(page.locator('.workroom')).toHaveAttribute('inert')
  const trash = page.locator('.side').getByRole('link', { name: ko.trash.title })
  await trash.focus()
  await expect(trash).not.toBeFocused()

  await reader.getByRole('heading', { level: 1 }).click()
  await page.keyboard.press('ControlOrMeta+k')
  await readerView(page).getByRole('button', { name: ko.reader.back }).focus()
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.press('ControlOrMeta+Backslash')
  await expect(page.getByRole('combobox', { name: ko.posts.search.label })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(readerView(page)).toHaveCount(0)
  await expect(sidebar).toBeVisible()

  await page.keyboard.press('ControlOrMeta+.')
  await readerPage(page)
  await reader.getByRole('heading', { level: 1 }).click()
  await page.keyboard.press('Escape')
  await expect(readerView(page)).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+.')
  await readerPage(page)
  await reader.getByRole('heading', { level: 1 }).click()
  await page.keyboard.press('ControlOrMeta+.')
  await expect(readerView(page)).toHaveCount(0)
})

test('블로그에서 메뉴를 접어도 작업실의 메뉴는 그대로다', async ({ page }) => {
  await page.setViewportSize(wide)
  await logIn(page)
  await page.goto('/admin/posts')
  const reader = await seeBlog(page)
  await reader.getByRole('button', { name: '사이드바 접기' }).click()
  await expect(reader.locator('html')).toHaveAttribute('data-sidebar', 'closed')
  await backToWorkroom(page)
  await expect(page.locator('.side')).toBeVisible()
  await page.reload()
  await expect(page.locator('.side')).toBeVisible()

  await page.getByRole('button', { name: ko.admin.closeSidebar }).click()
  await seeBlog(page)
  await backToWorkroom(page)
  await expect(page.locator('.rail').getByRole('button', { name: ko.reader.openBlog })).toBeVisible()
})

test('블로그의 메뉴가 열려 있으면 Esc는 그 메뉴부터 닫고, 좁은 화면에서 닫으면 메뉴 단추로 돌아온다', async ({ page }) => {
  await logIn(page)
  await page.goto('/admin/posts')
  const reader = await seeBlog(page)
  await reader.getByRole('button', { name: '메뉴' }).click()
  await expect(reader.locator('html')).toHaveAttribute('data-drawer', 'open')
  await page.keyboard.press('Escape')
  await expect(reader.locator('html')).not.toHaveAttribute('data-drawer')
  await expect(readerView(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(readerView(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: ko.admin.openSidebar })).toBeFocused()
})

test('바깥 링크와 작업실 링크는 새 탭으로 열고 독자 화면은 그대로 있다', async ({ page, baseURL }) => {
  await page.setViewportSize(wide)
  await logIn(page)
  await page.context().route('https://example.com/**', (route) => route.fulfill({ body: '밖' }))
  const { id } = await publicPost(page, '나가는 글', [
    linked('밖으로', 'https://example.com/away'),
    linked('작업실로', `${baseURL}/admin/trash`),
  ])
  await page.goto(`/admin/posts/${id}`)
  const reader = await seeAsReader(page)
  for (const [name, address] of [
    ['밖으로', 'https://example.com/away'],
    ['작업실로', `${baseURL}/admin/trash`],
  ] as const) {
    const opening = page.context().waitForEvent('page')
    await reader.getByRole('link', { name }).click()
    const opened = await opening
    await expect(opened).toHaveURL(address)
    await opened.close()
  }
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('나가는 글')
  await expect(wordsOf(page)).toHaveText(ko.reader.seesPublished)
})

test('막대는 블로그 위에 따로 있고, 어느 너비와 바탕에서도 막대의 것이 겹치거나 넘치지 않는다', async ({ page }) => {
  await logIn(page)
  const { id } = await publicPost(page, '막대를 재는 글', [paragraph('본문')])
  await titleOf(page).fill('막대를 재는 고친 글')
  await expect(page.getByText(ko.postEdit.save.saved)).toBeAttached()
  const draft = await createPost(page, '막대를 재는 나만 보는 글', [paragraph('본문')])
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const address of [`posts/${id}?reader=post`, `posts/${draft}?reader=post`, 'posts?reader=blog']) {
        await page.goto(`/admin/${address}`)
        const reader = await readerPage(page)
        const where = `${address} ${width}px ${colorScheme}`
        const bar = await box(page.locator('.reader-bar'))
        const frame = await box(page.locator('.reader-frame'))
        expect(Math.abs(frame.y - (bar.y + bar.height)), where).toBeLessThan(1)
        expect(Math.round(frame.y + frame.height), where).toBe(900)
        if (width < 960) await expect(reader.getByRole('banner'), where).toBeVisible()
        await expect(readerView(page).getByRole('button', { name: ko.reader.phone }), where).toHaveCount(width < 960 ? 0 : 1)
        const parts = await Promise.all((await page.locator('.reader-bar :is(a, button, p)').all()).map(box))
        for (const [n, part] of parts.entries()) {
          expect(part.x, where).toBeGreaterThanOrEqual(0)
          expect(part.x + part.width, where).toBeLessThanOrEqual(width)
          expect(part.y + part.height, where).toBeLessThanOrEqual(bar.y + bar.height)
          for (const other of parts.slice(n + 1)) {
            const apart =
              part.x + part.width <= other.x + 0.5 ||
              other.x + other.width <= part.x + 0.5 ||
              part.y + part.height <= other.y + 0.5 ||
              other.y + other.height <= part.y + 0.5
            expect(apart, where).toBe(true)
          }
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth), where).toBeLessThanOrEqual(width)
      }
    }
    await page.goto(`/admin/posts/${id}?reader=post`)
    await readerPage(page)
    for (const pressed of [ko.reader.edited, ko.reader.published]) {
      await readerView(page).getByRole('button', { name: pressed, exact: true }).click()
      for (const words of await page.locator('.reader-bar :is(a, p, button:not([aria-label]))').all())
        expect(await textContrast(words), `${await words.textContent()} ${colorScheme}`).toBeGreaterThanOrEqual(4.5)
    }
  }
})

test('위쪽 막대에 뒤집는 스위치가 없고, 좁은 글쓰기 화면의 독자 화면 단추는 이름이 남은 아이콘이다', async ({ page }) => {
  await logIn(page)
  const id = await createPost(page, '좁은 막대', [paragraph('본문')])
  await page.setViewportSize({ width: 320, height: 800 })
  for (const address of ['home', 'posts', `posts/${id}`]) {
    await page.goto(`/admin/${address}`)
    await expect(page.getByRole('main')).toBeVisible()
    await expect(page.getByRole('banner').getByRole('group')).toHaveCount(0)
  }
  const button = readerButton(page)
  await expect(button).toBeVisible()
  expect((await box(button)).width).toBeLessThanOrEqual(44)
  await page.setViewportSize(wide)
  expect((await box(button)).width).toBeGreaterThan(80)
  await expect(button).toHaveText(ko.reader.open)
})

test('페이지를 받지 못하면 까닭을 알리고 쓰던 화면에 머문다', async ({ page }) => {
  await page.setViewportSize(wide)
  await logIn(page)
  const id = await createPost(page, '받지 못할 글', [paragraph('본문')])
  await page.goto(`/admin/posts/${id}`)
  const toast = page.locator('.toast')
  await page.route('**/api/posts/*/preview', (route) => route.abort())
  await readerButton(page).click()
  await expect(toast).toHaveText(ko.common.networkError)
  await expect(page).not.toHaveURL(/reader=/)
  await expect(readerView(page)).toHaveCount(0)
  await page.unroute('**/api/posts/*/preview')
  await expect((await seeAsReader(page)).getByRole('heading', { level: 1 })).toHaveText('받지 못할 글')
  await backToWorkroom(page)
  await expect(toast).toHaveCount(0)

  const blogHome = (url: URL) => url.pathname === '/'
  await page.route(blogHome, (route) => route.abort())
  await page.getByRole('button', { name: ko.reader.openBlog }).click()
  await expect(toast).toHaveText(ko.common.networkError)
  await expect(readerView(page)).toHaveCount(0)
  await expect(page).not.toHaveURL(/reader=/)
  await page.unroute(blogHome)

  const reader = await seeBlog(page)
  await expect(toast).toHaveCount(0)
  await page.route('**/posts', (route) => route.fulfill({ status: 500, body: '고장' }))
  await reader.getByRole('link', { name: /전체 글/ }).first().click()
  await expect(toast).toHaveText(ko.error.internal)
  await expect(wordsOf(page)).toHaveText(ko.reader.blog)
  await expect(addressOf(page)).toHaveText(/\/$/)
  await expect(reader.getByText('고장')).toHaveCount(0)
})
