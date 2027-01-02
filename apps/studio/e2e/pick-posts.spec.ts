import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { accessIcon, createCategory, createPost, logIn, paragraph } from './studio.ts'

const headers = { 'X-Artisan': '1' }

async function stateOf(page: Page, id: string): Promise<string> {
  return ((await (await page.request.get(`/api/posts/${id}`)).json()) as { state: string }).state
}

test('여러 글을 골라 한 번에 발행하고, 모자란 글은 까닭과 함께 빠지며, 비공개로 바꾼 것은 되돌릴 수 있다', async ({
  page,
}) => {
  await logIn(page)
  const category = await createCategory(page, '골라서 발행')
  const ready = [
    await createPost(page, '다 쓴 글 하나', [paragraph('본문')], category),
    await createPost(page, '다 쓴 글 둘', [paragraph('본문')], category),
  ]
  const empty = await createPost(page, '제목만 있는 글', [paragraph('')], category)
  await page.goto(`/admin/posts?category=${category}`)
  const filter = page.getByRole('button', { name: ko.posts.show.label })
  const expectCounts = async (counts: string[]) => {
    await filter.click()
    await expect(page.getByRole('menuitemradio')).toHaveText(counts)
    await page.keyboard.press('Escape')
  }
  await expectCounts(['모든 글3', '공개0', '나만 보기3'])

  await page.getByRole('button', { name: ko.posts.pick.start, exact: true }).click()
  await page.getByRole('main').getByRole('listitem').filter({ hasText: '다 쓴 글 하나' }).click()
  await expect(page.getByRole('checkbox', { name: '다 쓴 글 하나 고르기' })).toBeChecked()
  await expect(page).toHaveURL(/\/admin\/posts\?/)
  for (const title of ['다 쓴 글 둘', '제목만 있는 글'])
    await page.getByRole('checkbox', { name: `${title} 고르기` }).check()
  const bar = page.getByRole('toolbar', { name: ko.posts.decide.label })
  await expect(bar).toContainText('3편 골랐어요')
  await expect(bar.getByRole('button', { name: ko.posts.decide.hide.button })).toHaveCount(0)
  await bar.getByRole('button', { name: ko.posts.decide.publish.button, exact: true }).click()
  const asked = page.getByRole('alertdialog')
  await expect(asked).toContainText('2편을 발행할까요?')
  await expect(asked).toContainText('‘제목만 있는 글’: 본문 없음')
  await asked.getByRole('button', { name: ko.posts.decide.publish.button, exact: true }).click()
  await expect(page.locator('.toast')).toContainText('2편을 발행했어요.')
  await expect(bar).toHaveCount(0)
  await expectCounts(['모든 글3', '공개2', '나만 보기1'])
  for (const id of ready) expect(await stateOf(page, id)).toBe('public')
  expect(await stateOf(page, empty)).toBe('draft')

  await filter.click()
  await page.getByRole('menuitemradio', { name: /^공개/ }).click()
  await expect(filter).toHaveText(ko.posts.show.public)
  await expect(page).toHaveURL(/show=public/)
  const rows = page.getByRole('main').locator('.rows > li')
  await expect(rows).toHaveCount(2)
  await expect(accessIcon(rows.first(), 'public')).toBeVisible()
  await page.getByRole('button', { name: ko.posts.pick.start, exact: true }).click()
  await page.getByRole('checkbox').first().check()
  await bar.getByRole('button', { name: ko.posts.decide.hide.button }).click()
  await expect(page.locator('.toast')).toContainText('1편을 비공개로 바꿨어요.')
  await expect(rows).toHaveCount(1)
  await page.locator('.toast').getByRole('button', { name: ko.common.undo }).click()
  await expect(rows).toHaveCount(2)
  for (const id of ready) expect(await stateOf(page, id)).toBe('public')
})

test('고친 내용이 있는 글은 물어본 뒤에 비공개로 바꾸고, 되돌리기로 고친 내용을 공개하지 않는다', async ({ page }) => {
  await logIn(page)
  const category = await createCategory(page, '고친 글 숨기기')
  const id = await createPost(page, '고친 글', [paragraph('본문')], category)
  const post = async () => (await (await page.request.get(`/api/posts/${id}`)).json()) as { version: number; body: unknown }
  await page.request.post(`/api/posts/${id}/publish`, { headers, data: { version: (await post()).version } })
  const { version, body } = await post()
  await page.request.put(`/api/posts/${id}`, {
    headers,
    data: { version, title: '아직 보여 주지 않을 제목', body, category_id: category },
  })

  await page.goto(`/admin/posts?category=${category}`)
  await expect(accessIcon(page.getByRole('main').locator('.rows > li'), 'changed')).toBeVisible()
  await page.getByRole('button', { name: ko.posts.pick.start, exact: true }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('toolbar').getByRole('button', { name: ko.posts.decide.hide.button }).click()
  const asked = page.getByRole('alertdialog')
  await expect(asked).toContainText(ko.posts.decide.hide.changed)
  await asked.getByRole('button', { name: ko.posts.decide.hide.button }).click()
  await expect(page.locator('.toast')).toContainText('1편을 비공개로 바꿨어요.')
  await expect(page.locator('.toast').getByRole('button')).toHaveCount(0)
  expect(await stateOf(page, id)).toBe('private')
})

test('고른 글을 묻지 않고 지우고, 공개 글은 남겨 까닭을 말하며, 되돌리기로 모두 제자리에 돌아온다', async ({ page }) => {
  await logIn(page)
  const category = await createCategory(page, '골라서 지우기')
  const drafts = [
    await createPost(page, '지울 글 하나', [paragraph('본문')], category),
    await createPost(page, '지울 글 둘', [paragraph('본문')], category),
  ]
  const shown = await createPost(page, '독자가 읽는 글', [paragraph('본문')], category)
  const read = async (id: string) => page.request.get(`/api/posts/${id}`)
  const { version } = (await (await read(shown)).json()) as { version: number }
  await page.request.post(`/api/posts/${shown}/publish`, { headers, data: { version } })
  const before = await Promise.all(drafts.map(async (id) => (await read(id)).json()))
  await page.goto(`/admin/posts?category=${category}`)
  const rows = page.getByRole('main').locator('.rows > li')
  await expect(rows).toHaveCount(3)
  await page.getByRole('button', { name: ko.posts.pick.start, exact: true }).click()
  for (const box of await page.getByRole('checkbox').all()) await box.check()
  const bar = page.getByRole('toolbar', { name: ko.posts.decide.label })

  await bar.getByRole('button', { name: ko.posts.decide.delete.button }).click()

  await expect(page.locator('.toast')).toContainText('2편을 지웠어요. 30일 동안 휴지통에 있어요.')
  await expect(page.locator('.toast')).toContainText('공개 글 1편은 먼저 비공개로 바꿔야 지울 수 있어요.')
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('독자가 읽는 글')
  for (const id of drafts) expect((await read(id)).status()).toBe(404)

  await page.locator('.toast').getByRole('button', { name: ko.common.undo }).click()
  await expect(rows).toHaveCount(3)
  expect(await Promise.all(drafts.map(async (id) => (await read(id)).json()))).toEqual(before)

  await expect(bar).toContainText('1편 골랐어요')
  await bar.getByRole('button', { name: ko.posts.decide.delete.button }).click()
  const refusal = page.getByRole('alertdialog')
  await expect(refusal).toContainText(ko.trash.publicHelp)
  await expect(refusal.getByRole('button')).toHaveText([ko.common.understood])
})
