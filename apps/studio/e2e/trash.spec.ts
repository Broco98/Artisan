import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createPost, logIn, paragraph, pickFromPostMenu, savedBlocks, type Doc } from './studio.ts'

const thisRun = Date.now().toString(36)
const headers = { 'X-Artisan': '1' }

async function openTrash(page: Page) {
  await page.getByRole('button', { name: ko.admin.openSidebar }).click()
  await page
    .getByRole('complementary', { name: ko.admin.sidebar })
    .getByRole('link', { name: ko.trash.title, exact: true })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: ko.trash.title })).toBeVisible()
}

const trashed = (page: Page, title: string) => page.getByRole('main').getByRole('listitem').filter({ hasText: title })

test('지운 글은 휴지통에 있고, 꺼내면 지우기 직전에 친 글자까지 그대로 돌아온다', async ({ page }) => {
  const title = `${thisRun} 되찾을 글`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('처음 쓴 글')])
  await page.goto(`/admin/posts/${id}`)
  const body = page.getByRole('textbox', { name: ko.postEdit.body })
  await body.click()
  await page.keyboard.press('ControlOrMeta+ArrowDown')
  await page.keyboard.type(' 지우기 직전')
  await pickFromPostMenu(page, ko.postEdit.delete.button)
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('휴지통에 30일 동안 남아요')
  await confirm.getByRole('button', { name: ko.postEdit.delete.confirm }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
  await expect(page.getByRole('heading', { level: 1, name: ko.posts.title })).toBeVisible()
  await expect(page.getByRole('link', { name: title })).toHaveCount(0)

  await openTrash(page)
  const item = trashed(page, title)
  await expect(item).toContainText('주인이 지웠어요')
  await item.getByRole('button', { name: ko.trash.restoreOf.replace('{{title}}', title) }).click()
  await expect(page.getByText(`‘${title}’을 꺼냈어요.`)).toBeVisible()
  await expect(item).toHaveCount(0)

  await page.goto('/admin/posts')
  await page.getByRole('link', { name: title }).click()
  await expect(body).toHaveText('처음 쓴 글 지우기 직전')
})

test('저장하지 못하면 고친 내용을 잃지 않게 글을 지우지 않고 까닭을 알린다', async ({ page }) => {
  const title = `저장이 막힌 글 ${thisRun}`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('처음 쓴 글')])
  await page.goto(`/admin/posts/${id}`)
  await page.route(`**/api/posts/${id}`, (route) =>
    route.request().method() === 'PUT' ? route.abort() : route.fallback(),
  )
  await page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true }).fill(`${title} 고침`)

  await pickFromPostMenu(page, ko.postEdit.delete.button)
  await page.getByRole('alertdialog').getByRole('button', { name: ko.postEdit.delete.confirm }).click()

  await expect(page.getByRole('alert')).toHaveText(ko.postEdit.delete.saveFailed)
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}$`))
  expect((await page.request.get(`/api/posts/${id}`)).status()).toBe(200)
})

function gate() {
  let release!: () => void
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  return { wait, release }
}

const titleBox = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true })
const bodyBox = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.body })
const confirmDelete = (page: Page) =>
  page.getByRole('alertdialog').locator('[data-variant="destructive"]')

async function openFromList(page: Page, id: string, title: string) {
  await page.goto('/admin/posts')
  await page.getByRole('link', { name: title }).click()
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}$`))
  await expect(titleBox(page)).toHaveValue(title)
}

async function restored(page: Page, id: string): Promise<Doc[]> {
  const reply = await page.request.post(`/api/trash/posts/${id}/restore`, { headers })
  expect(reply.status(), await reply.text()).toBe(200)
  return savedBlocks(page, id)
}

test('지우기 전의 저장을 기다리는 동안 뒤로 가도 글에 머물고, 저장하지 못하면 친 글자를 지킨 채 알린다', async ({ page }) => {
  const title = `느린 저장 뒤에 지울 글 ${thisRun}`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('처음 쓴 글')])
  await openFromList(page, id, title)
  const save = gate()
  await page.route(`**/api/posts/${id}`, async (route) => {
    if (route.request().method() !== 'PUT') return route.fallback()
    await save.wait
    await route.abort()
  })
  await titleBox(page).fill(`${title} 고침`)
  const saving = page.waitForRequest((request) => request.method() === 'PUT')
  await pickFromPostMenu(page, ko.postEdit.delete.button)
  await confirmDelete(page).click()
  await saving

  await page.evaluate(() => history.back())
  await page.waitForTimeout(300)
  save.release()

  await expect(page.getByRole('alert')).toHaveText(ko.postEdit.delete.saveFailed)
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}$`))
  await expect(page.locator('textarea.title')).toHaveValue(`${title} 고침`)
  expect((await page.request.get(`/api/posts/${id}`)).status()).toBe(200)
})

test('지우기를 확인한 뒤에는 더 칠 수 없어, 꺼낸 글이 화면에서 본 마지막 모습과 같다', async ({ page }) => {
  const title = `확인한 뒤에 칠 글 ${thisRun}`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('처음 쓴 글')])
  await openFromList(page, id, title)
  const save = gate()
  await page.route(`**/api/posts/${id}`, async (route) => {
    if (route.request().method() === 'PUT') await save.wait
    await route.fallback()
  })
  await bodyBox(page).click()
  await page.keyboard.press('ControlOrMeta+ArrowDown')
  await page.keyboard.type(' 지우기 직전')
  const place = (await bodyBox(page).locator('p').first().boundingBox())!
  await pickFromPostMenu(page, ko.postEdit.delete.button)
  await confirmDelete(page).click()

  await page.waitForTimeout(300)
  await page.mouse.click(place.x + place.width / 2, place.y + place.height / 2)
  await page.keyboard.type(' 확인한 뒤')
  const seen = await page.locator('.post-body p').first().textContent()
  save.release()
  await expect(page).toHaveURL(/\/admin\/posts$/)

  expect(await restored(page, id)).toEqual([paragraph(seen!)])
})

test('그림을 올리는 동안에는 지울 수 없고, 다 올라간 뒤에 지우면 꺼낸 글에 그 그림이 있다', async ({ page }) => {
  const title = `그림을 올리다 지울 글 ${thisRun}`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('처음 쓴 글')])
  await openFromList(page, id, title)
  const upload = gate()
  await page.route('**/api/images', async (route) => {
    await upload.wait
    await route.fallback()
  })
  await bodyBox(page).click()
  await page.keyboard.press('ControlOrMeta+ArrowDown')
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
  await expect(bodyBox(page).getByText(ko.image.uploading)).toBeVisible()

  await pickFromPostMenu(page, ko.postEdit.delete.button)
  await expect(confirmDelete(page)).toBeDisabled()
  await expect(page.getByRole('alertdialog')).toContainText(ko.postEdit.delete.uploading)
  upload.release()
  await confirmDelete(page).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)

  expect((await restored(page, id)).map((block) => block.type)).toContain('figure')
})

test('다른 기기에서 먼저 꺼낸 글을 꺼내려 하면 없다고 알리고 목록에서 뺀다', async ({ page }) => {
  const title = `두 기기에서 꺼낼 글 ${thisRun}`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('글')])
  expect((await page.request.delete(`/api/posts/${id}`, { headers })).status()).toBe(204)
  await page.goto('/admin/trash')
  await expect(trashed(page, title)).toBeVisible()
  expect((await page.request.post(`/api/trash/posts/${id}/restore`, { headers })).status()).toBe(200)

  await trashed(page, title).getByRole('button').click()

  await expect(page.getByText(ko.trash.gone)).toBeVisible()
  await expect(trashed(page, title)).toHaveCount(0)
})

test('휴지통이 비어 있으면 비었다고 알리고, 접은 메뉴의 아이콘 줄에서도 휴지통으로 간다', async ({ page }) => {
  await page.setViewportSize({ width: 1380, height: 900 })
  await logIn(page)
  await page.route('**/api/trash', (route) => route.fulfill({ json: { items: [] } }))
  await page.goto('/admin/posts')
  await page.getByRole('button', { name: ko.admin.closeSidebar }).click()

  await openTrashFromRail(page)

  await expect(page.getByText(ko.trash.empty)).toBeVisible()
})

test('빈 휴지통을 본 뒤에 글을 지우면, 다시 열 때 비었다고 하지 않는다', async ({ page }) => {
  const title = `나중에 지운 글 ${thisRun}`
  await logIn(page)
  await createPost(page, title, [paragraph('글')])
  await page.route('**/api/trash', (route) => route.fulfill({ json: { items: [] } }))
  await page.goto('/admin/posts')
  await openTrash(page)
  await expect(page.getByText(ko.trash.empty)).toBeVisible()
  await page.unroute('**/api/trash')
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route('**/api/trash', async (route) => {
    await held
    await route.fallback()
  })

  await page.getByRole('button', { name: ko.admin.openSidebar }).click()
  await page.getByRole('complementary').getByRole('link', { name: new RegExp(ko.posts.title) }).click()
  await page.getByRole('link', { name: title }).click()
  await pickFromPostMenu(page, ko.postEdit.delete.button)
  await page.getByRole('alertdialog').getByRole('button', { name: ko.postEdit.delete.confirm }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
  await openTrash(page)

  await expect(page.getByRole('main')).toContainText(ko.common.loading)
  await expect(page.getByText(ko.trash.empty)).toHaveCount(0)
  answer()
  await expect(trashed(page, title)).toBeVisible()
})

async function openTrashFromRail(page: Page) {
  const rail = page.getByRole('complementary', { name: ko.admin.sidebar })
  await rail.getByRole('link', { name: ko.trash.title, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: ko.trash.title })).toBeVisible()
}
