import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'

const headers = { 'X-Artisan': '1' }

async function firstLinkClearOfSidebarButton(page: Page, name: string) {
  const link = page.getByRole('main').getByRole('link', { name, exact: true })
  await expect(link).toBeVisible()
  const button = page.getByRole('button', { name: ko.admin.openSidebar })
  if (!(await button.isVisible())) return
  const [a, b] = [(await link.boundingBox())!, (await button.boundingBox())!]
  const overlaps = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  expect(overlaps, `${page.url()} ${page.viewportSize()!.width}px`).toBe(false)
}

test('사이드바 단추는 어느 너비에서도 화면 위쪽의 돌아가기 링크를 가리지 않는다', async ({ page }) => {
  const login = await page.request.post('/api/session', { headers, data: { password: E2E.password } })
  expect(login.status()).toBe(200)

  for (const width of [360, 412, 700, 768, 1000]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/admin/settings')
    await firstLinkClearOfSidebarButton(page, ko.settings.back)
    await page.goto('/admin/cards')
    await firstLinkClearOfSidebarButton(page, ko.app.name)
    await page.goto('/admin/cards/new')
    await firstLinkClearOfSidebarButton(page, ko.cardEdit.back)
    await page.goto('/admin/posts/00000000-0000-0000-0000-000000000000')
    await firstLinkClearOfSidebarButton(page, ko.postEdit.back)
  }
})
