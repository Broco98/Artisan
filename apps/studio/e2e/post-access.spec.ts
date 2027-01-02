import { expect, test, type Locator, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { drawnContrast } from './contrast.ts'
import { accessIcon, createCategory, createPost, logIn, paragraph } from './studio.ts'

const headers = { 'X-Artisan': '1' }
const ICON_CONTRAST = 3
const STATES = ['private', 'public', 'changed'] as const
const LONG_TITLE = '휴대폰에서 두 줄이 넘도록 길게 적은 제목도 아이콘 때문에 줄어들어 읽지 못하게 되지 않는다'

type State = (typeof STATES)[number]
type Posts = Record<State, { id: string; title: string }>

async function savePost(page: Page, id: string, changes: { title?: string; cover?: string }) {
  const post = (await (await page.request.get(`/api/posts/${id}`)).json()) as Record<string, unknown>
  const { version, title, body, category_id, cover } = post
  const data = { version, title, body, category_id, cover, ...changes }
  const saved = await page.request.put(`/api/posts/${id}`, { headers, data })
  expect(saved.status(), await saved.text()).toBe(200)
}

async function publish(page: Page, id: string) {
  const { version } = (await (await page.request.get(`/api/posts/${id}`)).json()) as { version: number }
  const published = await page.request.post(`/api/posts/${id}/publish`, { headers, data: { version } })
  expect(published.status(), await published.text()).toBe(200)
}

async function postInEveryState(page: Page, name: string, cover?: string): Promise<{ category: string; posts: Posts }> {
  const category = await createCategory(page, name)
  const write = async (title: string) => {
    const id = await createPost(page, title, [paragraph(`${name}의 첫 문단이 카드의 칸을 채운다. `.repeat(8))], category)
    if (cover) await savePost(page, id, { cover })
    return { id, title }
  }
  const posts = {
    private: await write(`${name} 나만 보는 글`),
    public: await write(`${name} 발행한 글`),
    changed: await write(`${name} 고치기 전`),
  }
  await publish(page, posts.public.id)
  await publish(page, posts.changed.id)
  posts.changed.title = `${name} 고치는 글`
  await savePost(page, posts.changed.id, { title: posts.changed.title })
  return { category, posts }
}

const itemOf = (page: Page, { title }: { title: string }) =>
  page.getByRole('main').getByRole('listitem').filter({ hasText: title })

async function searchFor(page: Page, words: string) {
  await page.keyboard.press('ControlOrMeta+k')
  await page.getByRole('combobox', { name: ko.posts.search.label }).fill(words)
}

const resultOf = (page: Page, { title }: { title: string }) =>
  page.getByRole('listbox', { name: ko.posts.search.results }).getByRole('option').filter({ hasText: title })

const box = async (element: Locator) => (await element.boundingBox())!
const drawingOf = (icon: Locator) => icon.evaluate((element) => element.innerHTML)

test('리스트, 카드, 내 글 검색에서 글마다 공개 상태를 아이콘 하나로 알리고, 그 이름을 읽어 준다', async ({ page }) => {
  await logIn(page)
  const { category, posts } = await postInEveryState(page, '상태 셋')

  const expectIcons = async (placeOf: (page: Page, post: { title: string }) => Locator) => {
    for (const state of STATES) {
      const place = placeOf(page, posts[state])
      await expect(accessIcon(place, state), state).toBeVisible()
      await expect(place.getByRole('img'), state).toHaveCount(1)
      await expect(place, state).not.toContainText(ko.posts.access[state])
    }
  }
  await page.goto(`/admin/posts?category=${category}`)
  await expectIcons(itemOf)
  const drawings = await Promise.all(STATES.map((state) => drawingOf(accessIcon(itemOf(page, posts[state]), state))))
  expect(new Set(drawings).size).toBe(STATES.length)

  await page.goto(`/admin/posts?category=${category}&grid=true`)
  await expectIcons(itemOf)

  await searchFor(page, '상태 셋')
  await expectIcons(resultOf)
  await expect(resultOf(page, posts.changed)).toHaveAccessibleName(
    new RegExp(`^${ko.posts.access.changed} ${posts.changed.title}`),
  )
})

test('리스트의 아이콘은 제목 길이와 상관없이 줄의 맨 앞 같은 자리에 있고, 글을 고를 때도 체크 상자와 함께 보인다', async ({
  page,
}) => {
  await logIn(page)
  const { category, posts } = await postInEveryState(page, '같은 자리')
  posts.private.title = LONG_TITLE
  await savePost(page, posts.private.id, { title: LONG_TITLE })
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(`/admin/posts?category=${category}`)
    const expectInLine = async (where: string) => {
      const lefts = new Set<number>()
      for (const state of STATES) {
        const item = itemOf(page, posts[state])
        const icon = await box(accessIcon(item, state))
        const title = await box(item.getByRole('heading'))
        lefts.add(Math.round(icon.x))
        expect(icon.x + icon.width, `${where} ${state}`).toBeLessThan(title.x)
        expect(Math.abs(icon.y + icon.height / 2 - (title.y + 12)), `${where} ${state}`).toBeLessThanOrEqual(1)
      }
      expect([...lefts], where).toHaveLength(1)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, where).toBeLessThanOrEqual(0)
    }
    await expect(accessIcon(itemOf(page, posts.private), 'private')).toBeVisible()
    await expectInLine(`${width}px`)

    await page.getByRole('button', { name: ko.posts.pick.start, exact: true }).click()
    const checkbox = page.getByRole('checkbox', { name: `${LONG_TITLE} 고르기` })
    await checkbox.check()
    await expectInLine(`${width}px 고르는 중`)
    const icon = await box(accessIcon(itemOf(page, posts.private), 'private'))
    const pick = await box(checkbox)
    expect(pick.x + pick.width, `${width}px`).toBeLessThan(icon.x)
  }
})

test('390px에서 제목은 아이콘을 뺀 줄의 너비를 모두 쓴다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await logIn(page)
  const category = await createCategory(page, '좁은 줄')
  await createPost(page, LONG_TITLE, [paragraph('본문')], category)
  await page.goto(`/admin/posts?category=${category}`)
  const title = page.getByRole('main').getByRole('heading', { name: LONG_TITLE })
  await expect(title).toBeVisible()
  expect((await box(title)).width).toBeGreaterThanOrEqual(300)
  expect(await title.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1)
})

test('필터 메뉴와 글쓰기 화면의 글 머리도 글 목록과 같은 아이콘을 쓰고, 글자는 그대로 읽는다', async ({ page }) => {
  await logIn(page)
  const { category, posts } = await postInEveryState(page, '같은 그림')
  await page.goto(`/admin/posts?category=${category}`)
  const drawings = {} as Record<State, string>
  for (const state of STATES) drawings[state] = await drawingOf(accessIcon(itemOf(page, posts[state]), state))

  await page.getByRole('button', { name: ko.posts.show.label }).click()
  for (const state of ['public', 'private'] as const) {
    const choice = page.getByRole('menuitemradio', { name: new RegExp(`^${ko.posts.show[state]}`) })
    await expect(choice.getByRole('img')).toHaveCount(0)
    expect(await drawingOf(choice.locator('.access-icon')), state).toBe(drawings[state])
  }

  for (const state of STATES) {
    await page.goto(`/admin/posts/${posts[state].id}`)
    const facts = page.locator('.sheet-facts')
    await expect(facts.getByText(ko.posts.access[state], { exact: true }), state).toBeAttached()
    await expect(facts.getByRole('img'), state).toHaveCount(0)
    expect(await drawingOf(facts.locator('.access-icon')), state).toBe(drawings[state])
  }
})

test('아이콘은 보통 줄, 마우스를 올린 줄, 고른 줄과 검색에서 밝은 바탕과 어두운 바탕 모두 대비가 3:1을 넘는다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await logIn(page)
  const { category, posts } = await postInEveryState(page, '줄의 대비')
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const state of STATES) {
      const legible = async (place: Locator, where: string) => {
        const contrast = await drawnContrast(accessIcon(place, state))
        expect(contrast, `${colorScheme} ${state} ${where}`).toBeGreaterThanOrEqual(ICON_CONTRAST)
      }
      await page.goto(`/admin/posts?category=${category}`)
      const item = itemOf(page, posts[state])
      await page.mouse.move(0, 0)
      await legible(item, '보통 줄')
      await item.getByRole('link').hover()
      await legible(item, '올린 줄')
      await page.getByRole('button', { name: ko.posts.pick.start, exact: true }).click()
      await item.hover()
      await legible(item, '고르는 중에 올린 줄')
      await item.click()
      await expect(item.getByRole('checkbox')).toBeChecked()
      await legible(item, '고른 줄')
      await searchFor(page, posts[state].title)
      await expect(resultOf(page, posts[state])).toHaveAttribute('aria-selected', 'true')
      await legible(resultOf(page, posts[state]), '고른 검색 결과')
    }
  }
})

test('카드의 아이콘은 표지 위에서는 바탕 동그라미로 표지 색과 상관없이, 첫 문단 위에서는 글을 가리지 않고 대비가 3:1을 넘는다', async ({
  page,
}) => {
  const plain = (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 10"><rect width="16" height="10" fill="${color}"/></svg>`
  await logIn(page)
  const covered = await postInEveryState(page, '표지 위', '/covers/sea.svg')
  const worded = await postInEveryState(page, '문단 위')
  const expectCoverDrawn = async (item: Locator, where: string) => {
    const cover = item.locator('.front img')
    await cover.scrollIntoViewIfNeeded()
    await expect
      .poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth), `${where} 표지 그림`)
      .toBeGreaterThan(0)
  }
  const expectLegible = async ({ category, posts }: typeof covered, where: string) => {
    await page.goto(`/admin/posts?category=${category}&grid=true`)
    for (const state of STATES) {
      const item = itemOf(page, posts[state])
      if (posts === covered.posts) await expectCoverDrawn(item, `${where} ${state}`)
      const contrast = await drawnContrast(accessIcon(item, state))
      expect(contrast, `${where} ${state}`).toBeGreaterThanOrEqual(ICON_CONTRAST)
    }
  }
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const color of ['#ffffff', '#000000', '#457b6b', '#8abdab']) {
      await page.route('**/covers/sea.svg', (route) =>
        route.fulfill({ contentType: 'image/svg+xml', body: plain(color) }),
      )
      await expectLegible(covered, `${colorScheme} 표지 ${color}`)
      await page.unroute('**/covers/sea.svg')
    }
    await expectLegible(worded, `${colorScheme} 첫 문단`)
  }
  for (const state of STATES) {
    const item = itemOf(page, worded.posts[state])
    const icon = await box(accessIcon(item, state))
    const words = await box(item.locator('.glimpse'))
    expect(words.x + words.width, state).toBeLessThanOrEqual(icon.x)
  }
})

test('글이 없는 목록에는 아이콘 없이 지금의 안내만 있다', async ({ page }) => {
  await logIn(page)
  const category = await createCategory(page, '빈 목록')
  await page.goto(`/admin/posts?category=${category}`)
  const main = page.getByRole('main')
  await expect(main.getByText(ko.posts.empty, { exact: true })).toBeVisible()
  await expect(main.getByRole('img')).toHaveCount(0)
})
