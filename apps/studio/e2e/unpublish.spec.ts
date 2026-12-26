import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'
import { makePrivate, openPublishWindow, pickFromPostMenu, publishPost } from './studio.ts'

async function logIn(page: Page) {
  await page.goto('/admin/login')
  await page.getByLabel(ko.login.password).fill(E2E.password)
  await page.getByRole('button', { name: ko.login.submit }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
}

async function publishedPost(page: Page, title: string): Promise<{ id: string; number: number }> {
  const headers = { 'X-Artisan': '1' }
  const category = await page.request.post('/api/categories', { headers, data: { name: `${title} 카테고리` } })
  expect(category.status(), await category.text()).toBe(201)
  const created = await page.request.post('/api/posts', { headers })
  expect(created.status()).toBe(201)
  const post = (await created.json()) as { id: string; version: number }
  const body = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: `${title}의 본문` }] }] }
  const saved = await page.request.put(`/api/posts/${post.id}`, {
    headers,
    data: { title, body, category_id: ((await category.json()) as { id: string }).id, version: post.version },
  })
  expect(saved.status(), await saved.text()).toBe(200)
  const published = await page.request.post(`/api/posts/${post.id}/publish`, {
    headers,
    data: { version: ((await saved.json()) as { version: number }).version },
  })
  expect(published.status(), await published.text()).toBe(200)
  return (await published.json()) as { id: string; number: number }
}

async function readerStatus(page: Page, number: number): Promise<number> {
  return (await page.request.get(`/posts/${number}`)).status()
}

test('주인은 공개 글을 비공개로 바꿨다가 같은 글 주소로 다시 발행하고, 비공개 글은 확인을 거쳐 지운다', async ({
  page,
}) => {
  await logIn(page)
  const post = await publishedPost(page, '숨겼다 지울 글')
  await page.goto(`/admin/posts/${post.id}`)
  const access = (name: string) => page.getByText(name, { exact: true })
  await expect(access(ko.posts.access.public)).toBeVisible()

  await pickFromPostMenu(page, ko.postEdit.delete.button)
  const refusal = page.getByRole('alertdialog')
  await expect(refusal).toContainText(ko.postEdit.delete.publicDescription)
  await expect(refusal.getByRole('button', { name: ko.postEdit.delete.confirm })).toHaveCount(0)
  await refusal.getByRole('button', { name: ko.postEdit.delete.close }).click()
  await expect(refusal).toBeHidden()
  expect(await readerStatus(page, post.number)).toBe(200)

  await makePrivate(page)
  await expect(access(ko.posts.access.private)).toBeVisible()
  await page.getByRole('button', { name: ko.postEdit.menu, exact: true }).click()
  await expect(page.getByRole('menuitem', { name: ko.postEdit.delete.button })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: ko.postEdit.publish.view })).toHaveCount(0)
  await page.keyboard.press('Escape')
  expect(await readerStatus(page, post.number)).toBe(404)

  expect(new URL(await publishPost(page)).pathname).toBe(`/posts/${post.number}`)
  await expect(access(ko.posts.access.public)).toBeVisible()
  expect(await readerStatus(page, post.number)).toBe(200)

  await makePrivate(page)
  await expect(access(ko.posts.access.private)).toBeVisible()
  await pickFromPostMenu(page, ko.postEdit.delete.button)
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText(ko.postEdit.delete.privateTitle)
  await expect(confirm).toContainText(ko.postEdit.delete.description)
  await confirm.getByRole('button', { name: ko.postEdit.delete.confirm }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
  await expect(page.getByRole('heading', { name: ko.posts.title })).toBeVisible()
  await expect(page.getByRole('main').getByRole('list')).toBeVisible()
  await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: '숨겼다 지울 글' })).toHaveCount(0)
  expect(await readerStatus(page, post.number)).toBe(404)
})

test('관리 화면과 블로그 주소가 달라도 발행본 링크와 복사한 주소는 공개 블로그를 가리킨다', async ({
  page,
  context,
}) => {
  await logIn(page)
  const post = await publishedPost(page, '주소가 다른 블로그')
  const publicUrl = 'https://blog.example.com/notes'
  const address = `${publicUrl}/posts/${post.number}`
  await page.route('**/api/me', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), public_url: publicUrl } })
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin })
  await page.goto(`/admin/posts/${post.id}`)
  await page.getByRole('button', { name: ko.postEdit.menu, exact: true }).click()
  await expect(page.getByRole('menuitem', { name: ko.postEdit.publish.view })).toHaveAttribute('href', address)
  await page.getByRole('menuitem', { name: ko.postEdit.publish.copy }).click()
  await expect(page.getByText(ko.postEdit.publish.copied)).toBeVisible()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(address)
  await page.evaluate(() => navigator.clipboard.writeText(''))
  const window = await openPublishWindow(page, ko.postEdit.publish.public)
  await expect(window.getByRole('link', { name: address, exact: true })).toHaveAttribute('href', address)
  await window.getByRole('button', { name: ko.postEdit.publish.addressCopy, exact: true }).click()
  await expect(window.getByRole('button', { name: ko.postEdit.publish.addressCopied })).toBeVisible()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(address)
})
