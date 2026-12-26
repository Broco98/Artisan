import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'

async function logIn(page: Page) {
  await page.setViewportSize({ width: 1380, height: 900 })
  await page.goto('/admin/login')
  await page.getByLabel(ko.login.password).fill(E2E.password)
  await page.getByRole('button', { name: ko.login.submit }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
}

test('검색을 취소하면 제목의 선택 영역을, 미리보기를 닫으면 본문의 입력 위치를 복원한다', async ({ page }) => {
  await logIn(page)
  await page.getByRole('complementary', { name: ko.admin.sidebar }).getByRole('button', { name: ko.posts.new, exact: true }).click()
  const title = page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true })
  await title.fill('수정 전')
  await title.press('End')
  await title.press('Shift+ArrowLeft')
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: ko.posts.search.label }).fill('다른 글')
  await page.keyboard.press('Escape')
  await expect(title).toBeFocused()
  await page.keyboard.insertText('후')
  await expect(title).toHaveValue('수정 후')

  const body = page.getByRole('textbox', { name: ko.postEdit.body })
  await body.click()
  await page.keyboard.type('AB')
  await page.keyboard.press('ArrowLeft')
  await page.getByRole('button', { name: ko.postEdit.preview.button, exact: true }).click()
  await expect(page.getByRole('dialog').locator('iframe').contentFrame().locator('article')).toContainText('AB')
  await page.keyboard.press('Escape')
  await expect(body).toBeFocused()
  await page.keyboard.type('X')
  await expect(body).toHaveText('AXB')
})

test('카테고리를 끌면 놓일 자리를 말과 선으로 알리고 그 자리에 놓인다', async ({ page }) => {
  await logIn(page)
  async function create(name: string, parent_id?: string) {
    const response = await page.request.post('/api/categories', {
      headers: { 'X-Artisan': '1' },
      data: { name, parent_id },
    })
    expect(response.status()).toBe(201)
    return ((await response.json()) as { id: string }).id
  }
  const moving = await create('위치 이동')
  const parent = await create('위치 묶음')
  await create('위치 첫째', parent)
  await create('위치 둘째', parent)
  await create('위치 다음')
  await page.reload()
  const rows = page.locator('.topic').filter({ hasText: '위치 ' })
  const names = rows.locator('.name')
  const unfold = () =>
    page.getByRole('button', { name: ko.categories.children.replace('{{name}}', '위치 묶음') }).click()
  await expect(names).toHaveText(['위치 이동', '위치 묶음', '위치 다음'])
  await unfold()
  await expect(names).toHaveText(['위치 이동', '위치 묶음', '위치 첫째', '위치 둘째', '위치 다음'])
  await rows.last().scrollIntoViewIfNeeded()
  const source = await rows.first().boundingBox()
  const target = await rows.nth(3).boundingBox()
  if (!source || !target) throw new Error('이동할 카테고리가 화면에 없다')
  await page.mouse.move(source.x + 35, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(target.x + 35, target.y + target.height - 4, { steps: 12 })
  await expect(page.locator('.category-ghost')).toHaveText('위치 이동‘위치 다음’ 위로')
  const line = (await page.locator('.category-line').boundingBox())!
  expect(Math.abs(line.y + line.height / 2 - (target.y + target.height))).toBeLessThan(3)
  const saved = page.waitForResponse('**/api/categories/' + moving + '/move')
  await page.mouse.up()
  expect((await saved).ok()).toBe(true)
  await expect(page.locator('.category-ghost')).toHaveCount(0)
  await page.reload()
  await unfold()
  await expect(names).toHaveText(['위치 묶음', '위치 첫째', '위치 둘째', '위치 이동', '위치 다음'])
  await expect(page.locator('.tree > li > .topic').filter({ hasText: '위치 이동' })).toHaveCount(1)
})

test('내 글 목록은 끝에 다가가면 저절로 이어지고, 받지 못하면 다시 받을 수 있다', async ({ page }) => {
  await logIn(page)
  const headers = { 'X-Artisan': '1' }
  const made = await page.request.post('/api/categories', { headers, data: { name: '이어지는 목록' } })
  const { id } = (await made.json()) as { id: string }
  for (let n = 1; n <= 45; n += 1) await page.request.post(`/api/posts?category=${id}`, { headers })
  let offline = true
  await page.route('**/api/posts?*page=3*', (route) => (offline ? route.abort() : route.fallback()))
  await page.goto(`/admin/posts?category=${id}`)
  const rows = page.getByRole('main').locator('.rows > li')
  await rows.last().scrollIntoViewIfNeeded()
  await expect(rows).toHaveCount(40)
  await rows.last().scrollIntoViewIfNeeded()
  await expect(page.getByText(ko.common.loadMoreFailed)).toBeVisible({ timeout: 15_000 })
  await expect(rows).toHaveCount(40)
  offline = false
  await page.getByRole('button', { name: ko.common.retry }).click()
  await expect(rows).toHaveCount(45)
})

test('글쓰기는 메뉴에 하나만 있고, 메뉴를 닫으면 아이콘 줄에서 글쓰기와 카테고리 이동을 한다', async ({ page }) => {
  await logIn(page)
  const write = page.getByRole('button', { name: ko.posts.new, exact: true })
  await expect(write).toHaveCount(1)
  await expect(page.getByRole('complementary', { name: ko.admin.sidebar })).toContainText(ko.posts.new)

  const made = await page.request.post('/api/categories', { headers: { 'X-Artisan': '1' }, data: { name: '줄에서 갈 곳' } })
  expect(made.status()).toBe(201)
  await page.reload()
  await page.getByRole('button', { name: ko.admin.closeSidebar }).click()
  const rail = page.getByRole('complementary', { name: ko.admin.sidebar })
  await expect(rail.getByRole('button', { name: ko.admin.openSidebar })).toBeFocused()
  await expect(page.getByRole('banner')).toHaveCount(0)
  await rail.getByRole('button', { name: ko.categories.title, exact: true }).click()
  await page.getByRole('menuitem', { name: /줄에서 갈 곳/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('줄에서 갈 곳')
  await rail.getByRole('button', { name: ko.categories.title, exact: true }).click()
  await page.getByRole('menuitem', { name: ko.categories.edit }).click()
  await expect(page.getByRole('dialog', { name: ko.categories.edit })).toBeVisible()
  await page.keyboard.press('Escape')
  await rail.getByRole('link', { name: ko.home.title, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: ko.home.title })).toBeVisible()
  await expect(write).toHaveCount(1)
  await write.click()
  await expect(page).toHaveURL(/\/admin\/posts\/[0-9a-f-]{36}$/)
})
