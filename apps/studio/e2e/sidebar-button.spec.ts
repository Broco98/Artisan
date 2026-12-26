import { expect, test, type Locator, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'

const headers = { 'X-Artisan': '1' }

async function expectClearOfSidebarButton(page: Page, first: Locator) {
  await expect(first).toBeVisible()
  const button = page.getByRole('button', { name: ko.admin.openSidebar })
  if (!(await button.isVisible())) return
  const [a, b] = [(await first.boundingBox())!, (await button.boundingBox())!]
  const overlaps = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  expect(overlaps, `${page.url()} ${page.viewportSize()!.width}px`).toBe(false)
}

test('사이드바 단추는 어느 너비에서도 화면 위쪽의 제목이나 돌아가기 링크를 가리지 않는다', async ({ page }) => {
  const login = await page.request.post('/api/session', { headers, data: { password: E2E.password } })
  expect(login.status()).toBe(200)

  for (const width of [360, 412, 700, 768, 1000]) {
    await page.setViewportSize({ width, height: 900 })
    for (const [address, name] of [
      ['settings', ko.settings.title],
      ['cards', ko.cards.title],
    ]) {
      await page.goto(`/admin/${address}`)
      await expectClearOfSidebarButton(page, page.getByRole('heading', { level: 1, name, exact: true }))
    }
    for (const [address, name] of [
      ['cards/new', ko.cardEdit.back],
      ['posts/00000000-0000-0000-0000-000000000000', ko.postEdit.backLabel],
    ]) {
      await page.goto(`/admin/${address}`)
      await expectClearOfSidebarButton(page, page.getByRole('banner').getByRole('link', { name, exact: true }))
    }
  }
})
