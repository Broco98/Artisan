import { expect, test } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'

test('카테고리를 끌어 옮긴 뒤 글을 쓰고 미리보기, 발행, 전역 검색으로 이어간다', async ({ page }) => {
  await page.setViewportSize({ width: 1380, height: 900 })
  await page.goto('/admin/login')
  await page.getByLabel(ko.login.password).fill(E2E.password)
  await page.getByRole('button', { name: ko.login.submit }).click()
  const sidebar = page.locator('.shelf')
  for (const name of ['공부', '아키텍처', '작업 일지']) {
    await sidebar.getByRole('button', { name: '카테고리 추가' }).click()
    await page.getByLabel('카테고리 이름').fill(name)
    await page.getByRole('button', { name: '추가', exact: true }).click()
    await expect(sidebar.getByText(name, { exact: true })).toBeVisible()
  }
  const section = (name: string) => sidebar.locator('.groupHead').filter({ hasText: name })
  await section('아키텍처').dragTo(section('공부'))
  await expect(section('아키텍처')).toHaveClass(/subtopic/)
  await section('아키텍처').locator('.nav').click()
  await expect(page.getByRole('heading', { name: /아키텍처/ })).toBeVisible()
  await sidebar.getByRole('button', { name: '글쓰기' }).click()
  await expect(page.getByRole('combobox', { name: '카테고리', exact: true }).locator('option:checked')).toHaveText(
    '공부 / 아키텍처',
  )
  const title = page.getByRole('textbox', { name: '제목', exact: true })
  await title.fill('작은 인터페이스로 글쓰기 흐름 정리하기')
  await page.locator('.tiptap').fill('기록과 발행을 분리하면 처음 쓰는 문장이 가벼워진다.')
  await page.getByRole('button', { name: '표지 추가' }).click()
  await page.getByRole('button', { name: '바다', exact: true }).click()
  await expect(page.getByRole('button', { name: '표지 교체' }).locator('img')).toHaveAttribute('src', '/covers/sea.svg')
  await page.getByRole('button', { name: '독자 미리보기' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.post-body')).toContainText('처음 쓰는 문장')
  await dialog.getByRole('button', { name: '휴대폰 너비' }).click()
  await expect(dialog.locator('.phone')).toBeVisible()
  await dialog.getByRole('button', { name: '발행하기' }).click()
  await expect(dialog).toContainText('공부 › 아키텍처')
  await dialog.getByRole('button', { name: '발행', exact: true }).click()
  const address = page.getByRole('link', { name: /현재 발행본 보기/ })
  await expect(address).toBeVisible()
  const href = await address.getAttribute('href')
  const published = await page.request.get(href!)
  expect(await published.text()).toContain('/covers/sea.svg')
  await title.fill('외부에 보이지 않는 변경')
  await page.keyboard.press('Control+k')
  await page.getByRole('textbox', { name: '검색어' }).fill('처음 쓰는 문장')
  await expect(dialog.locator('.result')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(title).toHaveValue('외부에 보이지 않는 변경')
  await page.getByRole('link', { name: '글 목록으로' }).click()
  await expect(page.getByRole('heading', { name: /외부에 보이지 않는 변경/ })).toBeVisible()
  await expect(page.locator('.summary .access')).toContainText('고친 내용은 나만 보기')
  expect(await (await page.request.get(href!)).text()).not.toContain('외부에 보이지 않는 변경')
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
  await page.getByRole('button', { name: '표지 추가' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: '바다' })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: '기본 표지 1' }).locator('img')).toHaveAttribute(
    'src',
    '/covers/snow.svg',
  )
  await dialog.getByRole('button', { name: ko.common.close, exact: true }).click()
  await expect(dialog).toBeHidden()
})
