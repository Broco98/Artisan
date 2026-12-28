import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createCategory, createPost, logIn, paragraph, savedBlocks, type Doc } from './studio.ts'

const headers = { 'X-Artisan': '1' }
const access = ko.posts.access
const emptyLine: Doc = { type: 'paragraph' }
const code: Doc = {
  type: 'codeBlock',
  attrs: { language: 'rust' },
  content: [{ type: 'text', text: 'fn main() {}' }],
}
const table: Doc = {
  type: 'table',
  content: [
    {
      type: 'tableRow',
      content: [
        { type: 'tableCell', attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [paragraph('표의 칸')] },
      ],
    },
  ],
}

const postBody = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.body })
const lastLine = (page: Page) => postBody(page).locator(':scope > p').last()
const accessShown = (page: Page, name: string) => page.locator('.sheet-facts').getByText(name, { exact: true })

function countSaves(page: Page): () => number {
  let saves = 0
  page.on('request', (request) => {
    if (request.method() === 'PUT') saves += 1
  })
  return () => saves
}

async function openPublished(page: Page, title: string, content: Doc[]): Promise<string> {
  await logIn(page)
  const id = await createPost(page, title, content, await createCategory(page, title))
  const { version } = (await (await page.request.get(`/api/posts/${id}`)).json()) as { version: number }
  const published = await page.request.post(`/api/posts/${id}/publish`, { headers, data: { version } })
  expect(published.status(), await published.text()).toBe(200)
  await page.goto(`/admin/posts/${id}`)
  await expect(accessShown(page, access.public)).toBeVisible()
  return id
}

for (const { name, block, inside } of [
  { name: '코드 블록으로', block: code, inside: 'fn main() {}' },
  { name: '표로', block: table, inside: '표의 칸' },
]) {
  const content = [paragraph('본문'), block]

  test(`${name} 끝나는 공개 글은 커서만 두면 저장하지 않고 공개로 남는다`, async ({ page }) => {
    const id = await openPublished(page, `${name} 끝난 글에 커서만`, content)
    const saves = countSaves(page)

    await postBody(page).getByText(inside).click()
    await expect(postBody(page).locator(':scope > p')).toHaveCount(2)
    await expect(page.getByRole('status')).toHaveText('')
    await expect(accessShown(page, access.public)).toBeVisible()

    await page.getByRole('navigation', { name: ko.common.path }).getByRole('link').click()
    await expect(page).toHaveURL(/\/admin\/posts\?category=[0-9a-f-]{36}$/)
    expect(saves()).toBe(0)
    expect(await savedBlocks(page, id)).toEqual(content)
  })

  test(`${name} 끝나는 공개 글 아래에 이어 쓰면 고친 글이 되고, 쓴 것을 지우면 다시 공개로 돌아온다`, async ({
    page,
  }) => {
    const id = await openPublished(page, `${name} 끝난 글 아래에 쓰기`, content)

    await postBody(page).getByText(inside).click()
    await expect(postBody(page).locator(':scope > p')).toHaveCount(2)
    await lastLine(page).click()
    await page.keyboard.type('더')
    await expect(accessShown(page, access.changed)).toBeVisible()
    await expect.poll(() => savedBlocks(page, id)).toEqual([...content, paragraph('더')])

    await page.keyboard.press('Backspace')
    await expect(lastLine(page)).toHaveText('')
    await expect.poll(() => savedBlocks(page, id)).toEqual(content)
    await expect(accessShown(page, access.public)).toBeVisible()
  })
}

test('끝에 빈 줄을 둔 채 발행한 글은 썼다 지워도 빈 줄이 남아 공개로 돌아온다', async ({ page }) => {
  const content = [paragraph('본문'), code, emptyLine]
  const id = await openPublished(page, '빈 줄로 끝나는 글', content)

  await lastLine(page).click()
  await page.keyboard.type('더')
  await expect(accessShown(page, access.changed)).toBeVisible()
  await expect.poll(() => savedBlocks(page, id)).toEqual([paragraph('본문'), code, paragraph('더')])

  await page.keyboard.press('Backspace')
  await expect(lastLine(page)).toHaveText('')
  await expect.poll(() => savedBlocks(page, id)).toEqual(content)
  await expect(accessShown(page, access.public)).toBeVisible()
})

test('링크 미리보기로 끝나는 메모는 커서만 두면 저장하지 않고, 그 아래에 쓴 것은 저장하고 지우면 처음 메모로 돌아온다', async ({ page }) => {
  await logIn(page)
  const memo = {
    type: 'doc',
    content: [
      paragraph('메모'),
      {
        type: 'linkPreview',
        attrs: { url: 'https://example.com/', title: null, image_url: null, site_name: null },
      },
    ],
  }
  const created = await page.request.post('/api/cards', {
    headers,
    data: { title: '미리보기로 끝나는 카드', tags: [], memo },
  })
  expect(created.status(), await created.text()).toBe(201)
  const { id } = (await created.json()) as { id: string }
  const savedMemo = async () => ((await (await page.request.get(`/api/cards/${id}`)).json()) as { memo: Doc }).memo
  await page.goto(`/admin/cards/${id}`)
  const saves = countSaves(page)

  const editor = page.getByRole('textbox', { name: ko.cardEdit.memo })
  const lines = editor.locator(':scope > p')
  await lines.first().click()
  await expect(lines).toHaveCount(2)
  await expect(page.getByRole('status')).toHaveText('')
  expect(saves()).toBe(0)
  expect(await savedMemo()).toEqual(memo)

  await lines.last().click()
  await page.keyboard.type('더')
  await expect.poll(savedMemo).toEqual({ type: 'doc', content: [...memo.content, paragraph('더')] })

  await page.keyboard.press('Backspace')
  await expect(lines.last()).toHaveText('')
  await expect.poll(savedMemo).toEqual(memo)
})
