import { expect, test } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'
import { accessIcon, backToWorkroom, pickFromPostMenu, publishFromWindow, seeAsReader } from './studio.ts'

test('카테고리를 끌어 옮긴 뒤 글을 쓰고 독자 화면으로 보고, 발행, 전역 검색으로 이어간다', async ({ page }) => {
  await page.setViewportSize({ width: 1380, height: 900 })
  await page.goto('/admin/login')
  await page.getByLabel(ko.login.password).fill(E2E.password)
  await page.getByRole('button', { name: ko.login.submit }).click()
  const sidebar = page.getByRole('complementary', { name: ko.admin.sidebar })
  await sidebar.getByRole('button', { name: ko.categories.edit }).click()
  const editor = page.getByRole('dialog', { name: ko.categories.edit })
  for (const name of ['공부', '아키텍처', '작업 일지']) {
    await editor.getByLabel(ko.categories.newLabel).fill(name)
    await page.keyboard.press('Enter')
    await expect(editor.getByText(name, { exact: true })).toBeVisible()
  }
  await page.keyboard.press('Escape')
  await expect(editor.getByRole('button', { name: ko.categories.new, exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(editor).toHaveCount(0)
  const section = (name: string) => sidebar.locator('.topic').filter({ hasText: name })
  await section('아키텍처').dragTo(section('공부'), { steps: 8 })
  await expect(sidebar.locator('.tree ul').getByText('아키텍처')).toBeVisible()
  await section('아키텍처').getByRole('link').click()
  await expect(page.getByRole('heading', { name: /아키텍처/ })).toBeVisible()
  await sidebar.getByRole('button', { name: '글쓰기' }).click()
  await expect(page.getByRole('combobox', { name: '카테고리', exact: true })).toHaveText('공부 › 아키텍처')
  const title = page.getByRole('textbox', { name: '제목', exact: true })
  await title.fill('작은 인터페이스로 글쓰기 흐름 정리하기')
  await page.locator('.tiptap').fill('기록과 발행을 분리하면 처음 쓰는 문장이 가벼워진다.')
  await pickFromPostMenu(page, ko.postEdit.cover.add)
  await page.getByRole('button', { name: '바다', exact: true }).click()
  await expect(page.getByRole('button', { name: '표지 바꾸기' }).locator('img')).toHaveAttribute('src', '/covers/sea.svg')
  await expect((await seeAsReader(page)).locator('article')).toContainText('처음 쓰는 문장')
  await page.getByRole('button', { name: ko.reader.phone }).click()
  await expect.poll(async () => (await page.locator('.reader-frame').boundingBox())!.width).toBeLessThanOrEqual(400)
  await backToWorkroom(page)
  await page.getByRole('banner').getByRole('button', { name: '발행', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '발행', exact: true })).toContainText('‘공부 › 아키텍처’')
  const href = await publishFromWindow(page, '발행')
  const published = await page.request.get(href)
  expect(await published.text()).toContain('/covers/sea.svg')
  await title.fill('외부에 보이지 않는 변경')
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: '검색어' }).fill('처음 쓰는 문장')
  await expect(page.getByRole('dialog').getByRole('option')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(title).toHaveValue('외부에 보이지 않는 변경')
  await page.getByRole('navigation', { name: ko.common.path }).getByRole('link', { name: '아키텍처' }).click()
  const item = page.getByRole('main').getByRole('link', { name: /외부에 보이지 않는 변경/ })
  await expect(accessIcon(item, 'changed')).toBeVisible()
  expect(await (await page.request.get(href)).text()).not.toContain('외부에 보이지 않는 변경')
})

test('서버가 추가한 기본 표지는 번역을 추가하기 전에도 선택기에 표시된다', async ({ page }) => {
  await page.goto('/admin/login')
  await page.getByLabel(ko.login.password).fill(E2E.password)
  await page.getByRole('button', { name: ko.login.submit }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
  const post = await page.request.post('/api/posts', { headers: { 'X-Artisan': '1' } })
  expect(post.status()).toBe(201)
  await page.route('**/api/posts/covers', (route) => route.fulfill({ json: ['/covers/snow.svg'] }))
  await page.route('**/covers/snow.svg', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }),
  )
  await page.goto(`/admin/posts/${(await post.json()).id}`)
  await pickFromPostMenu(page, ko.postEdit.cover.add)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: '바다' })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: '기본 표지 1' }).locator('img')).toHaveAttribute(
    'src',
    '/covers/snow.svg',
  )
  await dialog.getByRole('button', { name: ko.common.close, exact: true }).click()
  await expect(dialog).toBeHidden()
})
