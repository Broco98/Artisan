import { expect, test } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createCategory, createPost, logIn, paragraph, publishFromWindow } from './studio.ts'

const publish = ko.postEdit.publish

test('미리보기는 발행한 뒤 독자가 볼 글과 같고, 링크를 눌러도 쓰던 화면을 떠나지 않는다', async ({ page }) => {
  await logIn(page)
  const parent = await createCategory(page, '미리보기 묶음')
  const category = await createCategory(page, '미리보기 갈래', parent)
  const link = { type: 'link', attrs: { href: 'https://example.com/away' } }
  const id = await createPost(
    page,
    '미리 볼 글',
    [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: '첫 제목' }] },
      { type: 'paragraph', content: [{ type: 'text', text: '밖으로 가는 링크', marks: [link] }] },
      paragraph('마지막 문단'),
    ],
    category,
  )
  await page.goto(`/admin/posts/${id}`)
  await page.getByRole('button', { name: ko.postEdit.preview.button, exact: true }).click()
  const window = page.getByRole('dialog', { name: ko.postEdit.preview.title, exact: true })
  const reader = window.locator('iframe').contentFrame()
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('미리 볼 글')
  const previewed = await reader.locator('article').innerText()

  const editing = page.url()
  await reader.getByRole('link', { name: '밖으로 가는 링크' }).click()
  await reader.locator('main').getByRole('link', { name: '미리보기 갈래' }).first().click()
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('미리 볼 글')
  expect(page.url()).toBe(editing)
  expect(page.context().pages()).toHaveLength(1)

  await page.keyboard.press('Escape')
  await expect(window).toBeHidden()

  await page.getByRole('button', { name: ko.postEdit.preview.button, exact: true }).click()
  await window.getByRole('button', { name: publish.private, exact: true }).click()
  const address = await publishFromWindow(page, publish.private)
  await page.goto(address)
  expect(await page.locator('article').innerText()).toBe(previewed)
})

test('발행하면 창에 글 주소가 남고, 고칠 것이 없으면 다시 발행할 단추가 없다', async ({ page }) => {
  await logIn(page)
  const id = await createPost(page, '결과를 보는 글', [paragraph('본문')], await createCategory(page, '발행 결과'))
  await page.goto(`/admin/posts/${id}`)
  await page.getByRole('banner').getByRole('button', { name: publish.private, exact: true }).click()
  const window = page.getByRole('dialog')
  await window.getByRole('button', { name: publish.private, exact: true }).click()
  await expect(window.getByRole('heading', { name: publish.published })).toBeFocused()
  await expect(window.getByRole('link', { name: publish.view })).toHaveAttribute('href', /\/posts\/\d+$/)
  await page.keyboard.press('Escape')
  await expect(window).toBeHidden()

  await page.getByRole('banner').getByRole('button', { name: publish.public, exact: true }).click()
  await expect(window).toContainText(publish.settled)
  await expect(window.getByRole('button', { name: publish.changed, exact: true })).toHaveCount(0)
})
