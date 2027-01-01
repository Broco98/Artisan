import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { textContrast } from './contrast.ts'
import {
  createCategory,
  createPost,
  logIn,
  paragraph,
  pickFromPostMenu,
  savedBlocks,
  type Doc,
} from './studio.ts'

const thisRun = Date.now().toString(36)
const headers = { 'X-Artisan': '1' }
const DAY_MS = 24 * 60 * 60 * 1000
const AA_TEXT_CONTRAST = 4.5

async function openTrash(page: Page) {
  await page.getByRole('button', { name: ko.admin.openSidebar }).click()
  await page
    .getByRole('complementary', { name: ko.admin.sidebar })
    .getByRole('link', { name: ko.trash.title, exact: true })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: ko.trash.title })).toBeVisible()
}

const trashed = (page: Page, title: string) => page.getByRole('main').getByRole('listitem').filter({ hasText: title })
const titleOf = (row: Locator, title: string) => row.getByRole('button', { name: title, exact: true })
const restoreOf = (row: Locator, title: string) =>
  row.getByRole('button', { name: ko.trash.restoreOf.replace('{{title}}', title) })
const purgeOf = (row: Locator, title: string) =>
  row.getByRole('button', { name: ko.trash.purgeOf.replace('{{title}}', title) })
const purgeAll = (page: Page) => page.getByRole('button', { name: ko.trash.purgeAll, exact: true })
const notice = (page: Page) => page.locator('[aria-live="polite"]').filter({ has: page.locator('.toast') })
const undo = (page: Page) => notice(page).getByRole('button', { name: ko.common.undo })
const asked = (page: Page) => page.getByRole('alertdialog')
const deleteOpenPost = (page: Page) => pickFromPostMenu(page, ko.postEdit.delete.button)

async function postOf(page: Page, id: string): Promise<{ version: number; number: number | null }> {
  const reply = await page.request.get(`/api/posts/${id}`)
  expect(reply.status(), await reply.text()).toBe(200)
  return (await reply.json()) as { version: number; number: number | null }
}

async function moveToTrash(page: Page, id: string) {
  expect((await page.request.delete(`/api/posts/${id}`, { headers })).status()).toBe(204)
}

async function createPrivatePost(page: Page, title: string, category: string): Promise<string> {
  const id = await createPost(page, title, [paragraph('발행했다가 숨긴 글')], category)
  const { version } = await postOf(page, id)
  expect((await page.request.post(`/api/posts/${id}/publish`, { headers, data: { version } })).status()).toBe(200)
  expect((await page.request.post(`/api/posts/${id}/unpublish`, { headers })).status()).toBe(200)
  return id
}

test('글을 지우면 묻지 않고 휴지통으로 가고, 꺼내면 지우기 직전에 친 글자까지 그대로 돌아온다', async ({ page }) => {
  const title = `${thisRun} 되찾을 글`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('처음 쓴 글')])
  await page.goto(`/admin/posts/${id}`)
  const body = page.getByRole('textbox', { name: ko.postEdit.body })
  await body.click()
  await page.keyboard.press('ControlOrMeta+ArrowDown')
  await page.keyboard.type(' 지우기 직전')
  await deleteOpenPost(page)
  await expect(page).toHaveURL(/\/admin\/posts$/)
  await expect(asked(page)).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: ko.posts.title })).toBeVisible()
  await expect(notice(page)).toContainText(`‘${title}’을 지웠어요. 30일 동안 휴지통에 있어요.`)
  await expect(page.getByRole('link', { name: title })).toHaveCount(0)

  await openTrash(page)
  await expect(undo(page)).toBeVisible()
  const row = trashed(page, title)
  await expect(row).toContainText('처음 쓴 글 지우기 직전')
  await expect(row).toContainText('미분류')
  await expect(row).toContainText('오늘 지움')
  await titleOf(row, title).click()
  await restoreOf(row, title).click()
  await expect(notice(page)).toContainText(`‘${title}’을 꺼냈어요. 미분류에 있어요.`)
  await expect(row).toHaveCount(0)

  await page.goto('/admin/posts')
  await page.getByRole('link', { name: title }).click()
  await expect(body).toHaveText('처음 쓴 글 지우기 직전')
})

test('글을 지운 뒤 알림에서 되돌리면 카테고리와 상태와 글 번호까지 지우기 전과 같다', async ({ page }) => {
  const title = `${thisRun} 되돌릴 글`
  await logIn(page)
  const category = await createCategory(page, `${thisRun} 되돌리는 자리`)
  const id = await createPrivatePost(page, title, category)
  const before = await postOf(page, id)
  await page.goto(`/admin/posts/${id}`)
  await deleteOpenPost(page)
  await expect(page).toHaveURL(/\/admin\/posts$/)
  await expect(page.getByRole('link', { name: title })).toHaveCount(0)

  await undo(page).click()

  await expect(notice(page)).toContainText(ko.trash.undone)
  await expect(page.getByRole('link', { name: title })).toBeVisible()
  expect(await postOf(page, id)).toEqual(before)
})

test('지운 것을 되돌리지 못하면 까닭을 말하고, 알림에서 다시 되돌릴 수 있다', async ({ page }) => {
  const title = `${thisRun} 어렵게 되돌릴 글`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('글')])
  await page.goto(`/admin/posts/${id}`)
  await page.route('**/api/trash/posts/*/restore', (route) => route.abort())
  await deleteOpenPost(page)
  await undo(page).click()
  await expect(notice(page)).toContainText(ko.trash.notUndone.replace('{{why}}', ko.common.networkError))

  await page.unroute('**/api/trash/posts/*/restore')
  await undo(page).click()

  await expect(notice(page)).toContainText(ko.trash.undone)
  await expect(page.getByRole('link', { name: title })).toBeVisible()
})

test('저장하지 못하면 고친 내용을 잃지 않게 글을 지우지 않고 까닭을 알린다', async ({ page }) => {
  const title = `저장이 막힌 글 ${thisRun}`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('처음 쓴 글')])
  await page.goto(`/admin/posts/${id}`)
  await page.route(`**/api/posts/${id}`, (route) =>
    route.request().method() === 'PUT' ? route.abort() : route.fallback(),
  )
  await titleBox(page).fill(`${title} 고침`)

  await deleteOpenPost(page)

  await expect(notice(page)).toContainText(ko.postEdit.delete.saveFailed)
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}$`))
  expect((await page.request.get(`/api/posts/${id}`)).status()).toBe(200)
  await titleBox(page).fill(`${title} 또 고침`)
  await expect(titleBox(page)).toHaveValue(`${title} 또 고침`)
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
const saveStatus = (page: Page) => page.getByRole('banner').getByRole('status')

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
  await deleteOpenPost(page)
  await saving
  await expect(saveStatus(page)).toHaveText(ko.postEdit.delete.deleting)
  await expect(saveStatus(page).locator('svg')).toBeVisible()

  await page.evaluate(() => history.back())
  await page.waitForTimeout(300)
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}$`))
  save.release()

  await expect(notice(page)).toContainText(ko.postEdit.delete.saveFailed)
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}$`))
  await expect(page.locator('textarea.title')).toHaveValue(`${title} 고침`)
  expect((await page.request.get(`/api/posts/${id}`)).status()).toBe(200)
})

test('서버가 지웠다고 답하기 전에는 뒤로 가도 글에 머물고, 답하면 목록으로 간다', async ({ page }) => {
  const title = `느리게 지울 글 ${thisRun}`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('처음 쓴 글')])
  await openFromList(page, id, title)
  const deletion = gate()
  await page.route(`**/api/posts/${id}`, async (route) => {
    if (route.request().method() === 'DELETE') await deletion.wait
    await route.fallback()
  })
  const deleting = page.waitForRequest((request) => request.method() === 'DELETE')
  await deleteOpenPost(page)
  await deleting

  await page.evaluate(() => history.back())
  await page.waitForTimeout(300)
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}$`))
  await expect(saveStatus(page)).toHaveText(ko.postEdit.delete.deleting)
  await expect(saveStatus(page).locator('svg')).toBeVisible()
  deletion.release()

  await expect(page).toHaveURL(/\/admin\/posts$/)
  await expect(undo(page)).toBeVisible()
})

test('지우기를 누른 뒤에는 더 칠 수 없어, 꺼낸 글이 화면에서 본 마지막 모습과 같다', async ({ page }) => {
  const title = `지우기를 누른 뒤에 칠 글 ${thisRun}`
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
  await deleteOpenPost(page)

  await page.waitForTimeout(300)
  await page.mouse.click(place.x + place.width / 2, place.y + place.height / 2)
  await page.keyboard.type(' 누른 뒤')
  const seen = await page.locator('.post-body p').first().textContent()
  save.release()
  await expect(page).toHaveURL(/\/admin\/posts$/)

  expect(seen).toBe('처음 쓴 글 지우기 직전')
  expect(await restored(page, id)).toEqual([paragraph(seen!)])
})

test('그림을 올리는 동안에는 지우지 않고 까닭을 말하며, 다 올라간 뒤에 지우면 꺼낸 글에 그 그림이 있다', async ({
  page,
}) => {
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

  await deleteOpenPost(page)
  await expect(notice(page)).toContainText(ko.postEdit.delete.uploading)
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}$`))
  upload.release()
  await expect(bodyBox(page).locator('figure img')).toBeVisible()
  await deleteOpenPost(page)
  await expect(page).toHaveURL(/\/admin\/posts$/)

  expect((await restored(page, id)).map((block) => block.type)).toContain('figure')
})

test('휴지통은 첫 줄, 있던 자리, 지운 때, 발행했던 글인지를 보이고 누르면 그 자리에서 본문을 읽는다', async ({ page }) => {
  await logIn(page)
  const above = await createCategory(page, `${thisRun} 일상`)
  const category = await createCategory(page, `${thisRun} 텃밭`, above)
  const published = `${thisRun} 발행했던 글`
  const draft = `${thisRun} 초안`
  await moveToTrash(page, await createPrivatePost(page, published, category))
  await moveToTrash(page, await createPost(page, draft, [paragraph('첫 문단'), paragraph('둘째 문단')]))
  const untitledFirstLine = `${thisRun} 제목 없이 적은 첫 줄`
  await moveToTrash(page, await createPost(page, '', [paragraph(untitledFirstLine)]))
  await page.clock.setFixedTime(Date.now() + 2 * DAY_MS)
  await page.goto('/admin/trash')

  await expect(page.getByText(ko.trash.lead)).toBeVisible()
  await expect(trashed(page, published)).toContainText(`${thisRun} 일상 › ${thisRun} 텃밭`)
  await expect(trashed(page, published)).toContainText('2일 전 지움')
  await expect(trashed(page, published).getByText(ko.trash.publishedBefore, { exact: true })).toBeVisible()
  await expect(trashed(page, draft)).toContainText('미분류')
  await expect(trashed(page, draft).getByText(ko.trash.publishedBefore, { exact: true })).toHaveCount(0)
  const untitled = trashed(page, untitledFirstLine)
  await expect(titleOf(untitled, ko.posts.untitled)).toBeVisible()

  const opener = titleOf(trashed(page, draft), draft)
  await expect(opener).toHaveAttribute('aria-expanded', 'false')
  await trashed(page, draft).getByText('첫 문단').click({ force: true })
  await expect(opener).toHaveAttribute('aria-expanded', 'true')
  await expect(trashed(page, draft).locator('.post-body')).toContainText('둘째 문단')
  await titleOf(untitled, ko.posts.untitled).click()
  await expect(opener).toHaveAttribute('aria-expanded', 'false')
  await restoreOf(untitled, ko.posts.untitled).click()
  await expect(notice(page)).toContainText('제목 없는 글을 꺼냈어요. 미분류에 있어요.')
})

test('꺼낸 뒤 알림에서 되돌리면 글이 다시 휴지통에 있다', async ({ page }) => {
  const title = `${thisRun} 꺼냈다 되돌릴 글`
  await logIn(page)
  const category = await createCategory(page, `${thisRun} 꺼낸 자리`)
  const id = await createPost(page, title, [paragraph('글')], category)
  await moveToTrash(page, id)
  await page.goto('/admin/trash')
  const row = trashed(page, title)
  await titleOf(row, title).click()
  await restoreOf(row, title).click()
  await expect(notice(page)).toContainText(`${thisRun} 꺼낸 자리에 있어요.`)
  await expect(row).toHaveCount(0)
  expect((await page.request.get(`/api/posts/${id}`)).status()).toBe(200)

  await undo(page).click()

  await expect(row).toBeVisible()
  expect((await page.request.get(`/api/posts/${id}`)).status()).toBe(404)
})

test('꺼내지 못하면 그 줄에 까닭과 다시 하기가 남고, 다시 하면 꺼낸다', async ({ page }) => {
  const title = `${thisRun} 꺼내기 어려운 글`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('글')])
  await moveToTrash(page, id)
  await page.goto('/admin/trash')
  await page.route('**/api/trash/posts/*/restore', (route) => route.abort())
  const row = trashed(page, title)
  await titleOf(row, title).click()
  await restoreOf(row, title).click()

  const reason = ko.trash.notRestored.replace('{{why}}', ko.common.networkError)
  await expect(row.getByRole('alert')).toHaveText(reason)
  await titleOf(row, title).click()
  await expect(row.getByRole('alert')).toHaveText(reason)
  await row.getByRole('button', { name: ko.trash.tryAgain }).click()
  await expect(row.getByRole('alert')).toHaveText(reason)
  await page.unroute('**/api/trash/posts/*/restore')
  await row.getByRole('button', { name: ko.trash.tryAgain }).click()

  await expect(row).toHaveCount(0)
  expect((await page.request.get(`/api/posts/${id}`)).status()).toBe(200)
})

test('키보드만으로 펼쳐 읽고 꺼내며, 꺼낸 뒤 초점은 다음 줄에 있다', async ({ page }) => {
  const next = `${thisRun} 다음 줄의 글`
  const title = `${thisRun} 키보드로 꺼낼 글`
  await logIn(page)
  await moveToTrash(page, await createPost(page, next, [paragraph('다음 글')]))
  await moveToTrash(page, await createPost(page, title, [paragraph('첫 문단'), paragraph('둘째 문단')]))
  await page.goto('/admin/trash')
  const row = trashed(page, title)
  await titleOf(row, title).focus()
  await page.keyboard.press('Enter')
  await expect(row.locator('.post-body')).toContainText('둘째 문단')
  await page.keyboard.press('Tab')
  await expect(restoreOf(row, title)).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(row).toHaveCount(0)
  await expect(titleOf(trashed(page, next), next)).toBeFocused()
  await expect(notice(page)).toContainText(`‘${title}’을 꺼냈어요.`)
})

test('넓은 화면에서는 줄에 올리거나 초점이 가면 꺼내기가 보이고 바로 꺼낸다', async ({ browser, baseURL }) => {
  const wide = await browser.newContext({
    baseURL,
    viewport: { width: 1380, height: 900 },
    isMobile: false,
    hasTouch: false,
  })
  const page = await wide.newPage()
  const title = `${thisRun} 넓은 화면의 글`
  await logIn(page)
  await moveToTrash(page, await createPost(page, title, [paragraph('글')]))
  await page.goto('/admin/trash')
  const row = trashed(page, title)
  const restore = restoreOf(row, title)
  const date = row.locator('time')
  await expect(restore).toHaveCSS('opacity', '0')
  await expect(date).toHaveCSS('opacity', '1')

  await titleOf(row, title).focus()
  await page.keyboard.press('Tab')
  await expect(restore).toBeFocused()
  await expect(restore).toHaveCSS('opacity', '1')
  await restore.blur()
  await expect(restore).toHaveCSS('opacity', '0')
  await row.hover()
  await expect(restore).toHaveCSS('opacity', '1')
  await expect(date).toHaveCSS('opacity', '0')
  await restore.click()

  await expect(row).toHaveCount(0)
  await wide.close()
})

test('390px에서는 아주 긴 제목이 단추에 밀리지 않고, 펼친 곳의 단추로 꺼낸다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const title = `${thisRun} 여름 바다에서 찍은 사진 서른두 장과 그날 숙소로 돌아오는 버스 안에서 졸면서 적어 둔 아주 긴 제목의 글`
  await logIn(page)
  await moveToTrash(page, await createPost(page, title, [paragraph('사진은 서른두 장인데 바다가 제대로 나온 것은 네 장뿐이다.')]))
  await page.goto('/admin/trash')
  const row = trashed(page, title)
  const opener = titleOf(row, title)
  await expect(restoreOf(row, title)).toHaveCount(0)
  const [rowBox, titleBox] = [(await row.boundingBox())!, (await row.getByRole('heading').boundingBox())!]
  expect(titleBox.width).toBeGreaterThan(rowBox.width - 40)
  expect(rowBox.x + rowBox.width).toBeLessThanOrEqual(390)

  await opener.click()
  expect(
    await row.getByRole('heading').evaluate((heading) => heading.scrollHeight <= heading.clientHeight + 1),
  ).toBe(true)
  await restoreOf(row, title).click()
  await expect(row).toHaveCount(0)
  const toast = (await page.locator('.toast').boundingBox())!
  expect(toast.x).toBeGreaterThanOrEqual(0)
  expect(toast.x + toast.width).toBeLessThanOrEqual(390)
})

test('밝은 바탕과 어두운 바탕에서 휴지통의 글자 대비가 유지된다', async ({ page }) => {
  const title = `${thisRun} 대비를 볼 글`
  const firstLine = `${thisRun} 대비를 볼 첫 줄`
  await logIn(page)
  const category = await createCategory(page, `${thisRun} 대비`)
  await moveToTrash(page, await createPost(page, '', [paragraph(firstLine)]))
  await moveToTrash(page, await createPrivatePost(page, title, category))
  await page.route('**/api/trash/posts/*/restore', (route) => route.abort())
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await page.goto('/admin/trash')
    const row = trashed(page, title)
    const untitled = trashed(page, firstLine)
    const legible = async (text: Locator) =>
      expect(await textContrast(text), `${colorScheme}: ${await text.textContent()}`).toBeGreaterThanOrEqual(
        AA_TEXT_CONTRAST,
      )
    await legible(page.getByText(ko.trash.lead))
    await legible(titleOf(untitled, ko.posts.untitled))
    await legible(untitled.getByText(firstLine))
    await titleOf(row, title).click()
    await restoreOf(row, title).click()
    await legible(titleOf(row, title))
    await legible(row.getByText(ko.trash.publishedBefore, { exact: true }))
    await legible(row.locator('.trash-facts time'))
    await legible(row.locator('.trash-doing time'))
    await legible(purgeOf(row, title))
    await legible(purgeAll(page))
    await legible(row.locator('.post-body p'))
    await legible(row.getByRole('alert'))
    await legible(restoreOf(row, title))
  }
})

test('다른 기기에서 먼저 꺼낸 글을 꺼내려 하면 없다고 알리고 목록에서 뺀다', async ({ page }) => {
  const title = `두 기기에서 꺼낼 글 ${thisRun}`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('글')])
  await moveToTrash(page, id)
  await page.goto('/admin/trash')
  const row = trashed(page, title)
  await titleOf(row, title).click()
  await expect(row.locator('.post-body')).toBeVisible()
  expect((await page.request.post(`/api/trash/posts/${id}/restore`, { headers })).status()).toBe(200)

  await restoreOf(row, title).click()

  await expect(page.getByText(ko.trash.gone)).toBeVisible()
  await expect(row).toHaveCount(0)
})

const trashedBody = (page: Page, id: string) => page.request.get(`/api/trash/posts/${id}`)

test('펼친 글을 비우면 되돌릴 수 없다고 물은 뒤에만 지우고, 알림에 되돌리기가 없으며 초점은 다음 줄에 있다', async ({
  page,
}) => {
  const next = `${thisRun} 남을 글`
  const title = `${thisRun} 비울 글`
  await logIn(page)
  const kept = await createPost(page, next, [paragraph('남을 글')])
  await moveToTrash(page, kept)
  const id = await createPost(page, title, [paragraph('비울 글')])
  await moveToTrash(page, id)
  await page.goto('/admin/trash')
  const row = trashed(page, title)
  await expect(purgeOf(row, title)).toHaveCount(0)
  await titleOf(row, title).click()

  await purgeOf(row, title).press('Enter')
  await expect(asked(page)).toContainText(`‘${title}’을 비울까요?`)
  await expect(asked(page)).toContainText(ko.trash.purgeHelp)
  await expect(asked(page).getByRole('button', { name: ko.common.cancel })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(asked(page)).toHaveCount(0)
  await expect(purgeOf(row, title)).toBeFocused()
  expect((await trashedBody(page, id)).status()).toBe(200)

  await purgeOf(row, title).click()
  await asked(page).getByRole('button', { name: ko.trash.purge, exact: true }).click()

  await expect(notice(page)).toContainText(`‘${title}’을 비웠어요.`)
  await expect(undo(page)).toHaveCount(0)
  await expect(row).toHaveCount(0)
  await expect(titleOf(trashed(page, next), next)).toBeFocused()
  expect((await trashedBody(page, id)).status()).toBe(404)
  expect((await trashedBody(page, kept)).status()).toBe(200)
})

test('비우지 못하면 그 줄에 까닭이 남고, 다시 하면 비운다', async ({ page }) => {
  const title = `${thisRun} 비우기 어려운 글`
  await logIn(page)
  const id = await createPost(page, title, [paragraph('글')])
  await moveToTrash(page, id)
  await page.goto('/admin/trash')
  await page.route(`**/api/trash/posts/${id}`, (route) =>
    route.request().method() === 'DELETE' ? route.abort() : route.fallback(),
  )
  const row = trashed(page, title)
  await titleOf(row, title).click()
  await purgeOf(row, title).click()
  await asked(page).getByRole('button', { name: ko.trash.purge, exact: true }).click()

  await expect(row.getByRole('alert')).toHaveText(ko.trash.notPurged.replace('{{why}}', ko.common.networkError))
  await page.unroute(`**/api/trash/posts/${id}`)
  await row.getByRole('button', { name: ko.trash.tryAgain }).click()

  await expect(row).toHaveCount(0)
  expect((await trashedBody(page, id)).status()).toBe(404)
})

test('휴지통 비우기는 지금 몇 편이 지워지는지 묻고 모두 지우며, 빈 휴지통에는 단추가 없다', async ({ page }) => {
  await logIn(page)
  expect((await page.request.delete('/api/trash', { headers })).status()).toBe(204)
  const kept = await createPost(page, `${thisRun} 지우지 않은 글`, [paragraph('글')])
  const ids: string[] = []
  for (const title of [`${thisRun} 하나`, `${thisRun} 둘`]) {
    const id = await createPost(page, title, [paragraph('글')])
    await moveToTrash(page, id)
    ids.push(id)
  }
  await page.goto('/admin/trash')
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(2)
  const elsewhere = await createPost(page, `${thisRun} 다른 기기에서 지운 글`, [paragraph('글')])
  await moveToTrash(page, elsewhere)
  ids.push(elsewhere)

  await purgeAll(page).click()
  await expect(asked(page)).toContainText(ko.trash.purgeAllTitle)
  await expect(asked(page)).toContainText('글 3편이 지워지고 되돌릴 수 없어요.')
  await asked(page).getByRole('button', { name: ko.trash.purge, exact: true }).click()

  await expect(notice(page)).toContainText('글 3편을 비웠어요.')
  await expect(undo(page)).toHaveCount(0)
  await expect(page.getByRole('heading', { name: ko.trash.empty })).toBeVisible()
  await expect(purgeAll(page)).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: ko.trash.title })).toBeFocused()
  for (const id of ids) expect((await trashedBody(page, id)).status()).toBe(404)
  expect((await page.request.get(`/api/posts/${kept}`)).status()).toBe(200)
})

test('저절로 지워질 날은 펼친 줄에 있고, 이레 안으로 다가오면 지운 때 대신 줄에서 바로 보인다', async ({ page }) => {
  const title = `${thisRun} 사라질 날을 볼 글`
  await logIn(page)
  await moveToTrash(page, await createPost(page, title, [paragraph('글')]))
  const now = Date.now()
  const row = trashed(page, title)
  const inRow = row.locator('.trash-facts time')
  const whenOpen = row.locator('.trash-doing time')
  const day = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(now + 30 * DAY_MS)

  await page.clock.setFixedTime(now)
  await page.goto('/admin/trash')
  await expect(inRow).toHaveText('오늘 지움')
  await titleOf(row, title).click()
  await expect(whenOpen).toContainText(`${day}에 사라져요`)

  for (const [daysLater, words] of [
    [22, null],
    [23, '7일 후 사라져요'],
    [27, '3일 후 사라져요'],
    [29, '내일 사라져요'],
    [30, '오늘 사라져요'],
  ] as const) {
    await page.clock.setFixedTime(now + daysLater * DAY_MS)
    await page.goto('/admin/trash')
    if (words) await expect(inRow).toHaveText(words)
    else await expect(inRow).toContainText('지움')
    await titleOf(row, title).click()
    await expect(whenOpen).toHaveCount(words ? 0 : 1)
  }
})

test('휴지통이 비어 있으면 30일 규칙과 함께 알리고, 접은 메뉴의 아이콘 줄에서도 휴지통으로 간다', async ({ page }) => {
  await page.setViewportSize({ width: 1380, height: 900 })
  await logIn(page)
  await page.route('**/api/trash', (route) => route.fulfill({ json: { items: [] } }))
  await page.goto('/admin/posts')
  await page.getByRole('button', { name: ko.admin.closeSidebar }).click()

  await openTrashFromRail(page)

  await expect(page.getByRole('heading', { name: ko.trash.empty })).toBeVisible()
  await expect(page.getByText(ko.trash.emptyHelp)).toBeVisible()
  await expect(page.getByText(ko.trash.lead)).toHaveCount(0)
  await page.getByRole('main').getByRole('link', { name: ko.trash.toPosts }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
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
  await deleteOpenPost(page)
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
