import { devices, expect, test, type Locator, type Page } from '@playwright/test'

const DARK_ACCENT = 'rgb(138, 189, 171)'
const LIGHT_ACCENT = 'rgb(69, 123, 107)'

async function pageOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

async function scrollState(scroller: Locator) {
  return scroller.evaluate((element) => ({
    left: element.scrollLeft,
    hidden: element.scrollWidth - element.clientWidth,
  }))
}

async function fullestCell(page: Page) {
  return page.locator('.record-legend .level-4').evaluate((cell) => getComputedStyle(cell).backgroundColor)
}

test('휴대폰에서는 글쓰기 기록만 옆으로 밀리고 페이지는 넘치지 않으며 처음에는 오늘 쪽이 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/about')
  const scroller = page.locator('[data-record-scroll]')
  await expect(page.locator('main .blog-info dd')).toHaveCount(6)

  await scroller.scrollIntoViewIfNeeded()
  const state = await scrollState(scroller)
  expect(state.hidden).toBeGreaterThan(0)
  expect(state.left).toBeGreaterThanOrEqual(state.hidden - 1)
  expect(await pageOverflow(page)).toBe(0)
  await expect(page.locator('.record-cells i').last()).toBeInViewport()
  await expect(page.locator('.record-cells i').first()).not.toBeInViewport()
})

test('자바스크립트를 끈 브라우저에서도 숫자와 칸이 다 있고, 기록은 일별만 왼쪽부터 보인다', async ({ browser, baseURL }) => {
  const noScript = await browser.newContext({ ...devices['Pixel 7'], baseURL, javaScriptEnabled: false })
  const reader = await noScript.newPage()

  await reader.goto('/about')

  await expect(reader.locator('main .blog-info dd')).toHaveCount(6)
  expect(await reader.locator('.record-cells i').count()).toBeGreaterThanOrEqual(365)
  expect((await scrollState(reader.locator('[data-record-scroll]'))).left).toBe(0)
  await expect(reader.getByRole('button', { name: '주간' })).toHaveCount(0)
  expect(await pageOverflow(reader)).toBe(0)
  await noScript.close()
})

test('어두운 테마에서는 칸이 어두운 바탕에 맞는 색이 된다', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/about')
  expect(await fullestCell(page)).toBe(LIGHT_ACCENT)

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/about')
  expect(await fullestCell(page)).toBe(DARK_ACCENT)
})

test('기록은 일별로 시작하고 단추로 주간과 누적을 바꿔 보며, 막대에 마우스를 올리면 설명이 뜬다', async ({ browser, baseURL }) => {
  const wide = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 } })
  const reader = await wide.newPage()
  await reader.goto('/about')
  const record = reader.getByRole('region', { name: '글쓰기 기록' })
  const day = reader.locator('.record-cells')
  await expect(day).toBeVisible()
  await expect(record.getByRole('button', { name: '일별' })).toHaveAttribute('aria-pressed', 'true')

  for (const [name, view, about] of [
    ['주간', 'week', /부터 한 주 · \d+편 발행/],
    ['누적', 'sum', /까지 · 모두 \d+편/],
  ] as const) {
    await record.getByRole('button', { name }).click()
    await expect(record.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')
    await expect(day).toBeHidden()
    const bars = reader.locator(`.record-bars[data-record-view="${view}"]`)
    await expect(bars).toBeVisible()
    await bars.locator('i').last().hover()
    await expect(reader.locator('[data-tip]')).toHaveText(about)
  }
  await wide.close()
})
