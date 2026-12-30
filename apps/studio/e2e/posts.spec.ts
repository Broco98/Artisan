import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'
import { pickFromPostMenu } from './studio.ts'

async function logIn(page: Page) {
  await page.goto('/admin/login')
  await page.getByLabel(ko.login.password).fill(E2E.password)
  await page.getByRole('button', { name: ko.login.submit }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
}

async function hideTab(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

test('글쓰기를 누르면 커서가 새 글의 제목에 놓여 바로 쓰고, 써 둔 글을 열 때는 커서를 두지 않는다', async ({ page }) => {
  await logIn(page)
  await page.getByRole('button', { name: ko.posts.new, exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/posts\/[0-9a-f-]{36}$/)
  const address = page.url()
  const title = page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true })
  const body = page.getByRole('textbox', { name: ko.postEdit.body })

  await expect(title).toBeFocused()
  await page.keyboard.type('누르지 않고 쓴 제목')
  await page.keyboard.press('Enter')
  await expect(body).toBeFocused()
  await page.keyboard.type('누르지 않고 쓴 첫 줄')
  await expect(page).toHaveURL(address)
  await expect(title).toHaveValue('누르지 않고 쓴 제목')
  await expect(body).toHaveText('누르지 않고 쓴 첫 줄')
  await expect(page.getByRole('status')).toHaveText(ko.postEdit.save.saved)

  await page.reload()
  await expect(title).toHaveValue('누르지 않고 쓴 제목')
  await expect(title).not.toBeFocused()
})

test('주인은 새 글을 쓰고, 자동 저장을 기다리지 않고 탭을 숨겨 닫았다 열어도 마지막 글자까지 남아 있다', async ({
  page,
  context,
}) => {
  await logIn(page)
  await page.getByRole('button', { name: ko.posts.new, exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/posts\/[0-9a-f-]{36}$/)
  const address = page.url()

  await page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true }).fill('E2E 첫 글')
  const body = page.getByRole('textbox', { name: ko.postEdit.body })
  await body.click()
  await page.keyboard.type('소제목')
  await page.getByRole('button', { name: ko.postEdit.toolbar.heading2 }).click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('보통 글 ')
  await page.getByRole('button', { name: ko.postEdit.toolbar.bold }).click()
  await page.keyboard.type('굵은 글')
  await expect(page.getByRole('status')).toHaveText(ko.postEdit.save.saved)

  await page.getByRole('button', { name: ko.postEdit.toolbar.bold }).click()
  await page.keyboard.type(' 끝')
  await hideTab(page)
  await page.close()

  const reopened = await context.newPage()
  await expect(async () => {
    await reopened.goto(address)
    const body = reopened.getByRole('textbox', { name: ko.postEdit.body })
    await expect(body).toContainText('끝', { timeout: 1000 })
  }).toPass()
  await expect(reopened.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true })).toHaveValue('E2E 첫 글')
  const reopenedBody = reopened.getByRole('textbox', { name: ko.postEdit.body })
  await expect(reopenedBody.locator('h2')).toHaveText('소제목')
  await expect(reopenedBody.locator('p strong')).toHaveText('굵은 글')
  await expect(reopenedBody.locator('p').first()).toHaveText('보통 글 굵은 글 끝')

  await reopened.getByRole('navigation', { name: ko.common.path }).getByRole('link').click()
  const item = reopened.getByRole('link', { name: /E2E 첫 글/ })
  await expect(item.locator('.access')).toHaveCount(0)
})

test('주인은 초안을 확인을 거쳐 지운다', async ({ page }) => {
  await logIn(page)
  await page.goto('/admin/posts')
  await page.getByRole('button', { name: ko.posts.new, exact: true }).click()
  await page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true }).fill('지울 초안')
  await expect(page.getByRole('status')).toHaveText(ko.postEdit.save.saved)

  await pickFromPostMenu(page, ko.postEdit.delete.button)
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText(ko.postEdit.delete.description)
  await dialog.getByRole('button', { name: ko.postEdit.delete.cancel }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true })).toHaveValue('지울 초안')

  await pickFromPostMenu(page, ko.postEdit.delete.button)
  await page.getByRole('alertdialog').getByRole('button', { name: ko.postEdit.delete.confirm }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
  await expect(page.getByRole('heading', { name: ko.posts.title })).toBeVisible()
  await expect(page.getByRole('link', { name: /지울 초안/ })).toHaveCount(0)
})
