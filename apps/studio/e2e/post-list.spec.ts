import { devices, expect, test, type Page } from '@playwright/test'
import { E2E } from './env.ts'

const headers = { 'X-Artisan': '1' }
const POSTS = 45
const thisRun = Date.now().toString(36)
const NARROW = { width: 390, height: 844 }

async function logIn(page: Page) {
  const loggedIn = await page.request.post('/api/session', { headers, data: { password: E2E.password } })
  expect(loggedIn.ok(), await loggedIn.text()).toBe(true)
}

async function publishMany(page: Page, label: string, count: number) {
  await logIn(page)
  const category = await page.request.post('/api/categories', { headers, data: { name: label } })
  expect(category.status(), await category.text()).toBe(201)
  const { id } = (await category.json()) as { id: string }
  for (let n = 1; n <= count; n++) {
    const created = await page.request.post('/api/posts', { headers })
    const post = (await created.json()) as { id: string; version: number }
    const body = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: `${label} ${n}번 글의 본문` }] }] }
    const saved = await page.request.put(`/api/posts/${post.id}`, {
      headers,
      data: { title: `${label} ${n}`, body, category_id: id, version: post.version },
    })
    expect(saved.status(), await saved.text()).toBe(200)
    const published = await page.request.post(`/api/posts/${post.id}/publish`, {
      headers,
      data: { version: ((await saved.json()) as { version: number }).version },
    })
    expect(published.status(), await published.text()).toBe(200)
  }
}

const items = (page: Page) => page.locator('[data-post-list] .post-item')

async function total(page: Page): Promise<number> {
  return Number(await page.locator('main .list-head .count').innerText())
}

async function pageOverflow(page: Page): Promise<number> {
  return page.locator('html').evaluate((root) => root.scrollWidth - root.clientWidth)
}

async function scrollToEnd(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
}

test('홈은 끝까지 스크롤하면 20편씩 붙고, 다 받으면 모두 봤다고 알린다', async ({ page }) => {
  await publishMany(page, '이어 붙기', POSTS)
  await page.goto('/')
  const all = await total(page)
  expect(all).toBeGreaterThanOrEqual(POSTS)
  await expect(items(page)).toHaveCount(20)
  await expect(page.getByText(`${all}편을 모두 봤어요`)).toHaveCount(0)

  await scrollToEnd(page)
  await expect(items(page)).toHaveCount(40)

  await expect
    .poll(async () => {
      await scrollToEnd(page)
      return items(page).count()
    })
    .toBe(all)
  await expect(page.getByText(`${all}편을 모두 봤어요`)).toBeVisible()
})

test('이어 붙은 글도 묶지 않은 한 목록에 들어가고, 글마다 날짜가 보인다', async ({ page }) => {
  await publishMany(page, '한 목록', POSTS)
  await page.goto('/')
  await scrollToEnd(page)
  await expect(items(page)).toHaveCount(40)

  await expect(page.locator('[data-post-list] > ul')).toHaveCount(1)
  await expect(page.locator('[data-post-list]').getByRole('heading')).toHaveCount(40)
  for (const time of await items(page).locator('time').all()) await expect(time).toHaveText(/^\d+월 \d+일$/)
})

test('정렬을 바꾸면 첫 20편부터 다시 보이고, 보기만 바꾸면 받은 글이 그대로다', async ({ page }) => {
  await publishMany(page, '정렬과 보기', POSTS)
  await page.goto('/')
  await scrollToEnd(page)
  await expect(items(page)).toHaveCount(40)
  const firstTitle = await items(page).first().getByRole('heading').innerText()
  const front = items(page).first().locator('.front')
  await expect(front).toBeHidden()

  await page.getByRole('link', { name: '카드로 보기' }).click()
  await expect(page).toHaveURL(/view=card/)
  await expect(page.getByRole('link', { name: '카드로 보기' })).toHaveAttribute('aria-current', 'true')
  await expect(items(page)).toHaveCount(40)
  await expect(front).toBeVisible()

  await page.getByRole('link', { name: '최신순' }).click()
  await expect(page).toHaveURL(/sort=old/)
  await expect(page).toHaveURL(/view=card/)
  await expect(items(page)).toHaveCount(20)
  await expect(page.getByRole('link', { name: '오래된순' })).toBeVisible()
  expect(await items(page).first().getByRole('heading').innerText()).not.toBe(firstTitle)
})

test('고른 보기는 다른 목록으로 가도 이어지고, 주소에 적힌 보기가 먼저다', async ({ page }) => {
  await publishMany(page, '보기 기억', 1)
  await page.goto('/')
  const html = page.locator('html')
  await page.getByRole('link', { name: '카드로 보기' }).click()

  await page.goto('/')
  await expect(html).toHaveAttribute('data-post-view', 'card')
  await expect(page.getByRole('link', { name: '카드로 보기' })).toHaveAttribute('aria-current', 'true')
  await page.goto('/?view=list')
  await expect(html).toHaveAttribute('data-post-view', 'list')

  await page.goto('/')
  await page.getByRole('link', { name: '리스트로 보기' }).click()
  await page.goto('/')
  await expect(html).toHaveAttribute('data-post-view', 'list')
})

test('글을 열었다가 뒤로 가면 받은 글과 스크롤 위치가 그대로다', async ({ page }) => {
  await publishMany(page, '뒤로 가기', POSTS)
  await page.goto('/')
  await scrollToEnd(page)
  await expect(items(page)).toHaveCount(40)
  const target = items(page).nth(20)
  await target.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => window.scrollY)
  const href = await target.getByRole('link').getAttribute('href')

  await target.getByRole('link').click()
  await expect(page).toHaveURL(href ?? '')
  await page.goBack()

  await expect(items(page)).toHaveCount(40)
  await expect.poll(() => page.evaluate((expected) => Math.abs(window.scrollY - expected), before)).toBeLessThan(8)
})

test('중간 묶음으로 들어와 이어 받은 뒤 글을 열었다가 뒤로 가면, 그 묶음부터 받은 글과 스크롤 위치가 그대로다', async ({
  page,
}) => {
  await publishMany(page, '중간부터 뒤로 가기', POSTS)
  await page.goto('/?page=2')
  await expect(items(page)).toHaveCount(20)
  const firstHref = await items(page).first().getByRole('link').getAttribute('href')
  await scrollToEnd(page)
  await expect(items(page)).toHaveCount(40)
  await expect(page).toHaveURL('/?page=2&loaded=3')
  const target = items(page).nth(20)
  await target.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => window.scrollY)
  const href = await target.getByRole('link').getAttribute('href')

  await target.getByRole('link').click()
  await expect(page).toHaveURL(href ?? '')
  await page.goBack()

  await expect(items(page)).toHaveCount(40)
  await expect(items(page).first().getByRole('link')).toHaveAttribute('href', firstHref ?? '')
  await expect.poll(() => page.evaluate((expected) => Math.abs(window.scrollY - expected), before)).toBeLessThan(8)
})

test('저장해 둔 옛 전체 글 주소를 열면 검색어와 정렬과 보기를 지킨 채 홈에서 이어 본다', async ({ page }) => {
  const label = `옛주소${thisRun}`
  await publishMany(page, label, 21)

  await page.goto(`/posts?q=${encodeURIComponent(label)}&page=2&sort=old&view=card`)

  const landed = new URL(page.url())
  expect(landed.pathname).toBe('/')
  expect(landed.searchParams.get('q')).toBe(label)
  await expect(page.locator('html')).toHaveAttribute('data-post-view', 'card')
  await expect(items(page).getByRole('heading')).toHaveText([`${label} 21`])
})

test('자바스크립트를 끈 브라우저에서는 더 보기로 다음 20편을 보고, 정렬과 보기가 이어진다', async ({
  page,
  browser,
  baseURL,
}) => {
  await publishMany(page, '스크립트 없이 목록', POSTS)
  const noScript = await browser.newContext({ ...devices['Pixel 7'], baseURL, javaScriptEnabled: false, viewport: NARROW })
  const reader = await noScript.newPage()

  await reader.goto('/')
  await expect(items(reader)).toHaveCount(20)
  await reader.getByRole('link', { name: '최신순' }).click()
  await expect(reader).toHaveURL(/sort=old/)
  await reader.getByRole('link', { name: '카드로 보기' }).click()
  await expect(reader).toHaveURL(/sort=old&view=card/)
  await expect(reader.locator('html')).toHaveAttribute('data-post-view', 'card')

  await reader.getByRole('link', { name: '더 보기' }).click()

  await expect(reader).toHaveURL(/page=2&sort=old&view=card/)
  await expect(items(reader).first()).toBeVisible()
  await expect(reader.locator('html')).toHaveAttribute('data-post-view', 'card')
  expect(await pageOverflow(reader)).toBe(0)
  await noScript.close()
})

test('검색한 글도 스크롤하면 이어 붙고, 카드 보기와 정렬을 바꾸거나 다시 검색해도 이어진다', async ({ page }) => {
  await publishMany(page, '찾을 낱말', 25)
  await publishMany(page, '다른 것', 1)
  await page.goto('/')
  const search = page.getByRole('searchbox', { name: '글 검색' })
  await search.fill('찾을 본문')
  await search.press('Enter')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('검색 결과')
  await expect(search).toHaveValue('찾을 본문')
  expect(await total(page)).toBe(25)
  await scrollToEnd(page)
  await expect(items(page)).toHaveCount(25)
  await expect(page.getByText('25편을 모두 봤어요')).toBeVisible()
  expect(new URL(page.url()).searchParams.get('q')).toBe('찾을 본문')
  await page.reload()
  await expect(items(page)).toHaveCount(25)

  await page.getByRole('link', { name: '카드로 보기' }).click()
  await page.getByRole('link', { name: '최신순' }).click()
  await expect(items(page).first().getByRole('heading')).toHaveText('찾을 낱말 1')
  await search.fill('찾을 낱말 25')
  await search.press('Enter')
  await expect(items(page).first().getByRole('heading')).toHaveText('찾을 낱말 25')
  await expect(page).toHaveURL(/sort=old&view=card/)

  await page.getByRole('link', { name: '검색 지우기' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('전체 글')
  await expect(search).toHaveValue('')
  await expect(page).toHaveURL('/?sort=old&view=card')
})

test('자바스크립트를 끈 휴대폰에서도 검색하고, 맞는 글이 없으면 없다고 알린다', async ({ page, browser, baseURL }) => {
  await publishMany(page, '스크립트 없이 검색', 1)
  const noScript = await browser.newContext({ ...devices['Pixel 7'], baseURL, javaScriptEnabled: false, viewport: NARROW })
  const reader = await noScript.newPage()
  await reader.goto('/')
  const search = reader.getByRole('searchbox', { name: '글 검색' })

  await search.fill('스크립트 없이 검색')
  await search.press('Enter')
  await expect(items(reader)).toHaveCount(1)
  expect(await pageOverflow(reader)).toBe(0)
  await search.fill('어디에도 없는 낱말')
  await search.press('Enter')

  await expect(reader.getByText('‘어디에도 없는 낱말’에 맞는 글이 없어요.')).toBeVisible()
  await noScript.close()
})
