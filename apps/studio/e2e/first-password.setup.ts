import { expect, test } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'
import { firstSetupLink } from './setup-link.ts'

test('처음 설치한 주인은 서버가 준 링크로 비밀번호를 정하고 바로 글을 쓴다', async ({ page }) => {
  await page.goto('/admin/')
  await expect(page).toHaveURL(/\/admin\/setup$/)
  await expect(page.getByText(ko.setup.logsCommand)).toBeVisible()

  await page.goto(`/admin/setup#code=${'0'.repeat(64)}`)
  await expect(page.getByRole('heading', { name: ko.setup.unusableTitle })).toBeVisible()
  await expect(page.getByText(ko.setup.logsCommand)).toBeVisible()

  const link = firstSetupLink()
  await page.goto(link)
  const password = page.getByLabel(ko.newPassword.password, { exact: true })
  const again = page.getByLabel(ko.newPassword.again)
  const submit = page.getByRole('button', { name: ko.setup.submit })
  await expect(page.getByRole('heading', { name: ko.setup.title })).toBeVisible()

  await password.fill('가'.repeat(14))
  await again.fill('가'.repeat(14))
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('15자 이상')

  await password.fill(E2E.password)
  await again.fill(`${E2E.password}!`)
  await submit.click()
  await expect(page.getByRole('alert')).toHaveText(ko.newPassword.mismatch)

  await page.reload()
  await password.fill(E2E.password)
  await again.fill(E2E.password)
  await submit.click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
  await expect(page.getByRole('heading', { name: ko.posts.title })).toBeVisible()

  await page.goto(link)
  await expect(page.getByRole('heading', { name: ko.setup.unusableTitle })).toBeVisible()
  await page.getByRole('link', { name: ko.login.submit }).click()
  await expect(page).toHaveURL(/\/admin\/login$/)
})
