import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'
import { resetPassword, restoreE2ePassword } from './setup-link.ts'

const NEW_PASSWORD = 'e2e-changed-password'

async function logIn(page: Page, password: string) {
  await page.goto('/admin/login')
  await page.getByLabel(ko.login.password).fill(password)
  await page.getByRole('button', { name: ko.login.submit }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
}

async function fillNewPassword(page: Page, password: string) {
  await page.getByLabel(ko.newPassword.password, { exact: true }).fill(password)
  await page.getByLabel(ko.newPassword.again).fill(password)
}

test.afterEach(async ({ request }) => {
  await restoreE2ePassword(request)
})

test('설정에서 비밀번호를 바꾸면 이 기기만 남고 다른 기기는 새 비밀번호로 로그인한다', async ({
  page: phone,
  browser,
  baseURL,
}) => {
  const laptopContext = await browser.newContext({ baseURL })
  const laptop = await laptopContext.newPage()
  await logIn(phone, E2E.password)
  await logIn(laptop, E2E.password)
  await phone.goto('/admin/settings')
  const current = phone.getByLabel(ko.settings.password.current)
  const submit = phone.getByRole('button', { name: ko.settings.password.submit })

  await current.fill('틀린 비밀번호')
  await fillNewPassword(phone, NEW_PASSWORD)
  await submit.click()
  await expect(phone.getByRole('alert')).toHaveText('현재 비밀번호가 맞지 않습니다.')
  await expect(phone.getByRole('alertdialog')).toBeHidden()

  await current.fill(E2E.password)
  await submit.click()
  await expect(phone.getByRole('status')).toHaveText(ko.settings.password.changed)
  await expect(current).toHaveValue('')

  await phone.goto('/admin/posts')
  await expect(phone.getByRole('heading', { name: ko.posts.title })).toBeVisible()
  await laptop.goto('/admin/')
  await expect(laptop).toHaveURL(/\/admin\/login$/)
  await logIn(laptop, NEW_PASSWORD)
  await laptopContext.close()
})

test('비밀번호를 잊은 주인은 서버에서 받은 링크로 새 비밀번호를 정한다', async ({ page }) => {
  await page.goto('/admin/login')
  await page.getByText(ko.login.forgot).click()
  await expect(page.getByText(ko.login.forgotCommand)).toBeVisible()

  await page.goto(resetPassword())
  await expect(page.getByRole('heading', { name: ko.setup.resetTitle })).toBeVisible()
  await fillNewPassword(page, NEW_PASSWORD)
  await page.getByRole('button', { name: ko.setup.resetSubmit }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)

  await page.context().clearCookies()
  await logIn(page, NEW_PASSWORD)
})
