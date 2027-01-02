import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'
import {
  backToList,
  backToWorkroom,
  openPublishWindow,
  pickFromAccountMenu,
  publishFromWindow,
  publishPost,
  readerButton,
  readerView,
  seeAsReader,
  statusSentence,
  statusWindow,
  waitForSave,
} from './studio.ts'

const headers = { 'X-Artisan': '1' }
const publish = ko.postEdit.publish
const titleBox = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true })
const text = (value: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: value }] }],
})

async function logIn(page: Page) {
  await page.goto('/admin/login')
  await page.getByLabel(ko.login.password).fill(E2E.password)
  await page.getByRole('button', { name: ko.login.submit }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
}

async function preparePost(page: Page, title: string) {
  await logIn(page)
  const category = await page.request.post('/api/categories', { headers, data: { name: title } })
  expect(category.status()).toBe(201)
  const categoryId = ((await category.json()) as { id: string }).id
  const created = await page.request.post('/api/posts', { headers })
  expect(created.status()).toBe(201)
  const { id, version } = (await created.json()) as { id: string; version: number }
  const saved = await page.request.put(`/api/posts/${id}`, {
    headers,
    data: { version, title, category_id: categoryId, body: text('처음 본문') },
  })
  expect(saved.status()).toBe(200)
  const savedVersion = ((await saved.json()) as { version: number }).version
  return { id, categoryId, version: savedVersion }
}

function gate() {
  let release!: () => void
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  return { wait, release }
}

test('로그아웃은 마지막 저장이 실패하면 입력을 보존하고 다시 시도한 저장이 끝나야 세션을 닫는다', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  const { id } = await preparePost(page, '마지막 편집 내용')
  await page.goto(`/admin/posts/${id}`)
  await expect(titleBox(page)).toHaveValue('마지막 편집 내용')
  const save = gate()
  const order: string[] = []
  let failed = false
  await page.route(`**/api/posts/${id}`, async (route) => {
    if (route.request().method() !== 'PUT') return route.continue()
    if (!failed) {
      failed = true
      return route.abort()
    }
    await save.wait
    const response = await route.fetch()
    order.push('saved')
    await route.fulfill({ response })
  })
  page.on('request', (request) => {
    if (request.method() === 'DELETE' && request.url().endsWith('/api/session')) order.push('logout')
  })
  await titleBox(page).fill('세션을 닫기 전의 마지막 문장')
  await pickFromAccountMenu(page, ko.admin.logout)
  await expect(statusSentence(page)).toContainText(ko.postEdit.save.error)
  await expect(titleBox(page)).toHaveValue('세션을 닫기 전의 마지막 문장')
  expect(order).toEqual([])
  const retry = page.waitForRequest((request) => request.method() === 'PUT')
  await pickFromAccountMenu(page, ko.admin.logout)
  await retry
  expect(order).toEqual([])
  save.release()
  await expect(page).toHaveURL(/\/admin\/login$/)
  expect(order).toEqual(['saved', 'logout'])
  await logIn(page)
  const post = await page.request.get(`/api/posts/${id}`)
  expect(await post.json()).toMatchObject({ title: '세션을 닫기 전의 마지막 문장' })
})

test('저장에 실패하면 더 쓰지 않아도 다시 시도해 저장한다', async ({ page }) => {
  const { id } = await preparePost(page, '다시 시도하기 전')
  await page.goto(`/admin/posts/${id}`)
  await expect(titleBox(page)).toHaveValue('다시 시도하기 전')
  let failed = false
  await page.route(`**/api/posts/${id}`, (route) => {
    if (route.request().method() !== 'PUT' || failed) return route.continue()
    failed = true
    return route.abort()
  })
  await titleBox(page).fill('다시 시도해 저장한 제목')
  await expect(statusSentence(page)).toContainText(ko.postEdit.save.error)
  await expect(statusSentence(page)).toContainText(ko.postEdit.save.saved, { timeout: 10_000 })
  const post = await page.request.get(`/api/posts/${id}`)
  expect(await post.json()).toMatchObject({ title: '다시 시도해 저장한 제목' })
})

test('인터넷이 끊기면 끊겼다고 알리고 글에 머물게 하며, 이어지면 저절로 저장한다', async ({ page, context }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  const category = '끊기기 전'
  const { id } = await preparePost(page, category)
  await page.goto(`/admin/posts/${id}`)
  await expect(titleBox(page)).toHaveValue(category)
  const saving = statusSentence(page)

  await context.setOffline(true)
  await titleBox(page).fill('끊긴 동안 쓴 제목')
  await expect(saving).toContainText(ko.postEdit.save.offline)
  await backToList(page).click()
  await expect(page.getByText(ko.postEdit.save.stay, { exact: true })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}$`))
  await expect(saving).toContainText(ko.postEdit.save.offline)

  await context.setOffline(false)
  await expect(saving).toContainText(ko.postEdit.save.saved)
  const post = await page.request.get(`/api/posts/${id}`)
  expect(await post.json()).toMatchObject({ title: '끊긴 동안 쓴 제목' })
})

test('비공개 전환 시 다른 기기의 수정본을 발견하면 발행 전 내용을 직접 선택해야 한다', async ({ page }) => {
  const title = '비공개 전환 충돌'
  const { id, categoryId, version } = await preparePost(page, title)
  const published = await page.request.post(`/api/posts/${id}/publish`, { headers, data: { version } })
  expect(published.status()).toBe(200)
  const { number } = (await published.json()) as { number: number }
  await page.goto(`/admin/posts/${id}`)
  await expect(titleBox(page)).toHaveValue(title)
  const external = await page.request.put(`/api/posts/${id}`, {
    headers,
    data: { version, title, category_id: categoryId, body: text('두 번째 기기의 개인 기록') },
  })
  expect(external.status()).toBe(200)
  await statusSentence(page).click()
  await statusWindow(page).getByRole('button', { name: publish.unpublish }).click()
  const conflict = page.getByRole('alertdialog', { name: ko.conflict.title })
  await expect(conflict).toBeVisible()
  await expect(page.locator('.sentence')).toHaveText(`${ko.posts.access.private} · ${ko.postEdit.save.conflict}`)
  await expect(page.getByRole('status')).toHaveText(`${ko.posts.access.private}. ${ko.postEdit.save.conflict}`)
  expect((await page.request.get(`/posts/${number}`)).status()).toBe(404)
  await conflict.getByRole('button', { name: ko.conflict.overwrite }).click()
  await waitForSave(page)
  await publishPost(page)
  await expect(statusSentence(page)).toContainText(ko.postEdit.readersSee.public)
  const reader = await page.request.get(`/posts/${number}`)
  const html = await reader.text()
  expect(html).toContain('처음 본문')
  expect(html).not.toContain('두 번째 기기의 개인 기록')
})

test('공개 경로 조회 중이거나 지정한 카테고리가 사라지면 발행할 수 없다', async ({ page }) => {
  const { id, categoryId } = await preparePost(page, '사라진 경로 확인')
  await page.goto(`/admin/posts/${id}`)
  await expect(page.getByRole('combobox', { name: ko.postEdit.category.label })).toHaveText('사라진 경로 확인')
  const load = gate()
  await page.route('**/api/categories', async (route) => {
    await load.wait
    await route.continue()
  })
  const dialog = await openPublishWindow(page, publish.private)
  const submit = dialog.getByRole('button', { name: publish.private, exact: true })
  await expect(dialog).toContainText(publish.checkingPath)
  await expect(submit).toBeDisabled()
  const deleted = await page.request.delete(`/api/categories/${categoryId}`, { headers })
  expect(deleted.status()).toBe(204)
  load.release()
  await expect(dialog).toContainText(publish.unavailablePath)
  await expect(submit).toBeDisabled()
})

test('본문 그림을 올리는 동안에는 독자 화면과 발행을 기다리고 완료한 그림을 그대로 공개한다', async ({ page }) => {
  const { id } = await preparePost(page, '지연된 본문 그림')
  const upload = gate()
  await page.route('**/api/images', async (route) => {
    await upload.wait
    await route.continue()
  })
  await page.goto(`/admin/posts/${id}`)
  const editor = page.getByRole('textbox', { name: ko.postEdit.body })
  await editor.getByText('처음 본문').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  const chooser = page.waitForEvent('filechooser')
  await page.keyboard.type('/그림')
  await expect(page.getByRole('option', { name: ko.postEdit.blocks.figure, exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await page.keyboard.press('Enter')
  const buffer = readFileSync(new URL('../../server/tests/fixtures/images/ownership.png', import.meta.url))
  await (await chooser).setFiles([{ name: 'photo.png', mimeType: 'image/png', buffer }])
  await expect(editor.getByText(ko.image.uploading)).toBeVisible()
  await expect(readerButton(page)).toBeDisabled()
  await page.keyboard.press('ControlOrMeta+.')
  await expect(page).not.toHaveURL(/reader=/)
  await expect(readerView(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: publish.private, exact: true })).toBeDisabled()
  upload.release()
  await expect(editor.locator('figure img')).toBeVisible()
  const src = await editor.locator('figure img').getAttribute('src')
  await expect((await seeAsReader(page)).locator('figure img')).toHaveAttribute('src', src!)
  await backToWorkroom(page)
  await page.getByRole('banner').getByRole('button', { name: publish.private, exact: true }).click()
  await publishFromWindow(page, publish.private)
  await expect(statusSentence(page)).toContainText(ko.postEdit.readersSee.public)
  const post = await page.request.get(`/api/posts/${id}`)
  const { number } = (await post.json()) as { number: number }
  const reader = await page.request.get(`/posts/${number}`)
  expect(await reader.text()).toContain(src!)
})

test('공개 경로 조회가 실패하면 이전 경로로 발행할 수 없고 다시 불러온 뒤에 발행할 수 있다', async ({ page }) => {
  const { id } = await preparePost(page, '경로 다시 불러오기')
  await page.goto(`/admin/posts/${id}`)
  await expect(page.getByRole('combobox', { name: ko.postEdit.category.label })).toHaveText('경로 다시 불러오기')
  await page.route('**/api/categories', (route) => route.abort())
  const dialog = await openPublishWindow(page, publish.private)
  const submit = dialog.getByRole('button', { name: publish.private, exact: true })
  await expect(dialog).toContainText(publish.unavailablePath, { timeout: 15_000 })
  await expect(submit).toBeDisabled()
  await page.unroute('**/api/categories')
  await dialog.getByRole('button', { name: ko.common.reload }).click()
  await expect(dialog).toContainText(publish.scope.replace('{{path}}', '경로 다시 불러오기'))
  await expect(submit).toBeEnabled()
})
