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

test('상위 카테고리 아래로 옮기면 마지막 하위 항목 뒤에 표시선과 실제 위치가 일치한다', async ({ page }) => {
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
  const target = await rows.nth(1).boundingBox()
  if (!source || !target) throw new Error('이동할 카테고리가 화면에 없다')
  await page.mouse.move(source.x + 35, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(target.x + 35, target.y + target.height - 4, { steps: 12 })
  await expect(rows.nth(3)).toHaveClass(/after/)
  await expect(rows.nth(1)).not.toHaveClass(/after/)
  const saved = page.waitForResponse('**/api/categories/' + moving + '/move')
  await page.mouse.up()
  expect((await saved).ok()).toBe(true)
  await page.reload()
  await unfold()
  await expect(names).toHaveText(['위치 묶음', '위치 첫째', '위치 둘째', '위치 이동', '위치 다음'])
  await expect(page.locator('.tree > li > .topic').filter({ hasText: '위치 이동' })).toHaveCount(1)
})
