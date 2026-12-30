import { expect, test, type Browser, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'
import { openAccountMenu } from './studio.ts'

const headers = { 'X-Artisan': '1' }
const titleBox = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true })
const bodyBox = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.body })
const dialog = (page: Page) => page.getByRole('alertdialog', { name: ko.login.againTitle })

async function logIn(page: Page) {
  await page.goto('/admin/login')
  await page.getByLabel(ko.login.password).fill(E2E.password)
  await page.getByRole('button', { name: ko.login.submit }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
}

async function openNewPost(page: Page) {
  await logIn(page)
  const created = await page.request.post('/api/posts', { headers })
  expect(created.status()).toBe(201)
  const { id } = (await created.json()) as { id: string }
  await page.goto(`/admin/posts/${id}`)
  await expect(titleBox(page)).toBeVisible()
  return id
}

async function logOutEverywhereFromAnotherDevice(browser: Browser, baseURL: string | undefined) {
  const phone = await browser.newContext({ baseURL })
  const login = await phone.request.post('/api/session', { headers, data: { password: E2E.password } })
  expect(login.status()).toBe(200)
  expect((await phone.request.delete('/api/sessions', { headers })).status()).toBe(204)
  await phone.close()
}

async function logInAgain(page: Page) {
  await dialog(page).getByLabel(ko.login.password).fill(E2E.password)
  await dialog(page).getByRole('button', { name: ko.login.submit }).click()
  await expect(dialog(page)).toBeHidden()
}

test('글을 쓰다 로그인이 끝나면 그 자리에서 다시 로그인해 이어서 쓴다', async ({ page, browser, baseURL }) => {
  const id = await openNewPost(page)
  await bodyBox(page).click()
  await page.keyboard.type('앞뒤')
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('status')).toHaveText(ko.postEdit.save.saved)
  await logOutEverywhereFromAnotherDevice(browser, baseURL)

  await page.keyboard.type('가운데')
  await expect(dialog(page)).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}$`))
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeVisible()
  await dialog(page).getByLabel(ko.login.password).fill('틀린 비밀번호')
  await dialog(page).getByRole('button', { name: ko.login.submit }).click()
  await expect(dialog(page).getByRole('alert')).toHaveText(ko.login.wrongPassword)

  await logInAgain(page)
  await expect(page.getByRole('status')).toHaveText(ko.postEdit.save.saved)
  await expect(bodyBox(page)).toBeFocused()
  await page.keyboard.type('!')
  await expect(bodyBox(page)).toHaveText('앞가운데!뒤')
  await expect
    .poll(async () => JSON.stringify(await (await page.request.get(`/api/posts/${id}`)).json()))
    .toContain('앞가운데!뒤')
})

test('로그인이 끝난 채 네트워크가 끊겼다 이어져도 쓰던 글이 남는다', async ({ page, context, browser, baseURL }) => {
  const id = await openNewPost(page)
  await logOutEverywhereFromAnotherDevice(browser, baseURL)
  const reloads: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'GET' && request.url().endsWith(`/api/posts/${id}`)) reloads.push(request.url())
  })
  await context.setOffline(true)
  await titleBox(page).fill('잠든 노트북에서 쓰던 제목')
  await expect(page.getByRole('status')).toHaveText(ko.postEdit.save.offline)
  await context.setOffline(false)

  await expect(dialog(page)).toBeVisible()
  expect(reloads, '다시 불러오다 실패하면 편집 화면이 오류 화면으로 바뀐다').toEqual([])
  await logInAgain(page)
  await expect(titleBox(page)).toHaveValue('잠든 노트북에서 쓰던 제목')
  await expect(page.getByRole('status')).toHaveText(ko.postEdit.save.saved)
  const post = await page.request.get(`/api/posts/${id}`)
  expect(await post.json()).toMatchObject({ title: '잠든 노트북에서 쓰던 제목' })
})

test('다른 탭에서 다시 로그인하면 돌아온 탭의 창이 닫히고 쓰던 글을 저장한다', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  await openNewPost(page)
  await logOutEverywhereFromAnotherDevice(browser, baseURL)
  await titleBox(page).fill('두 탭에서 쓰던 제목')
  await expect(dialog(page)).toBeVisible()

  const anotherTab = await context.newPage()
  await logIn(anotherTab)
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))

  await expect(dialog(page)).toBeHidden()
  await expect(titleBox(page)).toHaveValue('두 탭에서 쓰던 제목')
  await expect(page.getByRole('status')).toHaveText(ko.postEdit.save.saved)
})

test('새 카드를 적다 로그인이 끝나도 다시 로그인하면 카드가 저장된다', async ({ page, browser, baseURL }) => {
  await logIn(page)
  await page.goto('/admin/cards/new')
  const title = page.getByRole('textbox', { name: ko.cardEdit.titleLabel, exact: true })
  await expect(title).toBeVisible()
  await logOutEverywhereFromAnotherDevice(browser, baseURL)

  await title.fill('로그인이 끝나도 남을 생각')
  await expect(dialog(page)).toBeVisible()
  await logInAgain(page)

  await expect(page).toHaveURL(/\/admin\/cards\/[a-f0-9-]{36}$/)
  await expect(title).toHaveValue('로그인이 끝나도 남을 생각')
})

test('이미 끝난 로그인에서 로그아웃하면 다시 묻지 않고 로그인 화면으로 간다', async ({ page, browser, baseURL }) => {
  await logIn(page)
  await openAccountMenu(page)
  await logOutEverywhereFromAnotherDevice(browser, baseURL)

  await page.getByRole('menuitem', { name: ko.admin.logout, exact: true }).click()

  await expect(page).toHaveURL(/\/admin\/login$/)
  await logIn(page)
  await expect(dialog(page)).toBeHidden()
})
