import { expect, type FrameLocator, type Locator, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'

const publish = ko.postEdit.publish
const headers = { 'X-Artisan': '1' }

export interface Doc {
  type: string
  attrs?: Record<string, unknown>
  marks?: { type: string; attrs?: Record<string, unknown> }[]
  content?: Doc[]
  text?: string
}

export const paragraph = (text: string): Doc => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })

export async function logIn(page: Page) {
  const login = await page.request.post('/api/session', { headers, data: { password: E2E.password } })
  expect(login.status()).toBe(200)
}

export async function createCategory(page: Page, name: string, parent_id?: string): Promise<string> {
  const reply = await page.request.post('/api/categories', { headers, data: { name, parent_id } })
  expect(reply.status(), await reply.text()).toBe(201)
  return ((await reply.json()) as { id: string }).id
}

export async function createPost(page: Page, title: string, content: Doc[], category_id?: string): Promise<string> {
  const created = await page.request.post('/api/posts', { headers })
  expect(created.status()).toBe(201)
  const { id, version } = (await created.json()) as { id: string; version: number }
  const data = { version, title, category_id, body: { type: 'doc', content } }
  const saved = await page.request.put(`/api/posts/${id}`, { headers, data })
  expect(saved.status(), await saved.text()).toBe(200)
  return id
}

export async function editPost(page: Page, id: string, changes: { title?: string; cover?: string }) {
  const post = (await (await page.request.get(`/api/posts/${id}`)).json()) as Record<string, unknown>
  const { version, title, body, category_id, cover } = post
  const data = { version, title, body, category_id, cover, ...changes }
  const saved = await page.request.put(`/api/posts/${id}`, { headers, data })
  expect(saved.status(), await saved.text()).toBe(200)
}

export async function publishAsSaved(page: Page, id: string) {
  const { version } = (await (await page.request.get(`/api/posts/${id}`)).json()) as { version: number }
  const published = await page.request.post(`/api/posts/${id}/publish`, { headers, data: { version } })
  expect(published.status(), await published.text()).toBe(200)
}

export async function savedBlocks(page: Page, id: string): Promise<Doc[]> {
  const reply = await page.request.get(`/api/posts/${id}`)
  return ((await reply.json()) as { body: Doc }).body.content ?? []
}

export async function pick(picker: Locator, name: string) {
  await picker.click()
  await picker.page().getByRole('option', { name, exact: true }).click()
  await expect(picker).toHaveText(name)
}

export const accountButton = (page: Page) =>
  page.getByRole('button', { name: ko.admin.account.replace('{{name}}', E2E.blogName), exact: true })

export const writeButton = (page: Page) => page.getByRole('button', { name: ko.posts.new, exact: true })

export const accessIcon = (within: Locator, access: keyof typeof ko.posts.access) =>
  within.getByRole('img', { name: ko.posts.access[access], exact: true })

export const studioMenu = (page: Page) => page.getByRole('complementary', { name: ko.admin.sidebar })

export async function openAccountMenu(page: Page) {
  const account = accountButton(page)
  const openSidebar = page.getByRole('button', { name: ko.admin.openSidebar })
  await expect(account.or(openSidebar).first()).toBeVisible()
  if (!(await account.isVisible())) await openSidebar.click()
  await account.click()
}

export async function pickFromAccountMenu(page: Page, name: string) {
  await openAccountMenu(page)
  await page.getByRole('menuitem', { name, exact: true }).click()
}

export async function pickFromPostMenu(page: Page, name: string) {
  await page.getByRole('button', { name: ko.postEdit.menu, exact: true }).click()
  await page.getByRole('menuitem', { name, exact: true }).click()
}

export const statusSentence = (page: Page) =>
  page.getByRole('banner').getByRole('button', { name: /^(나만 보기|공개)( · |$)/ })

const SETTLED_IN_PRIVATE = /^나만 보기( · 저장됨)?$/
const UNTIL_EDIT_IS_NOTICED = 200

export async function waitForSave(page: Page) {
  await page.waitForTimeout(UNTIL_EDIT_IS_NOTICED)
  await expect(statusSentence(page)).toHaveText(SETTLED_IN_PRIVATE)
}

export const backToList = (page: Page) =>
  page.getByRole('banner').getByRole('link', { name: ko.postEdit.back, exact: true })

export const statusWindow = (page: Page) => page.getByRole('dialog', { name: ko.postEdit.access, exact: true })

export async function openPublishWindow(page: Page, name: string): Promise<Locator> {
  await page.getByRole('banner').getByRole('button', { name, exact: true }).click()
  const window = page.getByRole('dialog', { name, exact: true })
  await expect(window).toBeVisible()
  return window
}

export async function publishFromWindow(page: Page, name: string): Promise<string> {
  await page.getByRole('dialog', { name, exact: true }).getByRole('button', { name, exact: true }).click()
  await readerPage(page)
  await expect(readerView(page).getByRole('status')).toHaveText(ko.reader.done)
  const address = await readerView(page).locator('.blog-address').getAttribute('href')
  await backToWorkroom(page)
  return address!
}

export const readerView = (page: Page) => page.getByRole('dialog', { name: ko.reader.open, exact: true })

export const readerButton = (page: Page) =>
  page.getByRole('banner').getByRole('button', { name: ko.reader.open, exact: true })

export async function readerPage(page: Page): Promise<FrameLocator> {
  await expect(readerView(page)).toBeVisible()
  await expect(page.locator('.reader-frame')).toHaveCount(1)
  return page.locator('.reader-frame:not([data-waiting])').contentFrame()
}

export async function seeAsReader(page: Page): Promise<FrameLocator> {
  await readerButton(page).click()
  return readerPage(page)
}

export async function seeBlog(page: Page): Promise<FrameLocator> {
  await pickFromAccountMenu(page, ko.reader.openBlog)
  return readerPage(page)
}

export async function backToWorkroom(page: Page) {
  await readerView(page).getByRole('button', { name: ko.reader.back, exact: true }).click()
  await expect(readerView(page)).toHaveCount(0)
}

export async function publishPost(page: Page, name: string = publish.private): Promise<string> {
  await openPublishWindow(page, name)
  return publishFromWindow(page, name)
}

export async function makePrivate(page: Page) {
  await statusSentence(page).click()
  await statusWindow(page).getByRole('button', { name: publish.unpublish, exact: true }).click()
  await expect(statusWindow(page)).toContainText(publish.unpublished)
  await expect(statusWindow(page)).toContainText(publish.unpublishedHelp)
  await page.keyboard.press('Escape')
  await expect(statusWindow(page)).toHaveCount(0)
}
