import { expect, test, type Locator, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { textContrast } from './contrast.ts'
import { E2E } from './env.ts'
import {
  accountButton,
  backToWorkroom,
  createCategory,
  createPost,
  logIn,
  openAccountMenu,
  paragraph,
  pickFromPostMenu,
  readerPage,
  readerView,
  seeBlog,
  studioMenu,
  writeButton,
} from './studio.ts'

const headers = { 'X-Artisan': '1' }
const thisRun = Date.now().toString(36)
const wide = { width: 1280, height: 800 }
const FINGER = 44
const TEXT_CONTRAST = 4.5
const ICON_CONTRAST = 3
const LONG_NAME = '겨울에는 빵을 굽고 여름에는 오래 걷는 사람의 아주 긴 블로그 이름'

const trashLink = (page: Page) => studioMenu(page).getByRole('link', { name: ko.trash.title, exact: true })
const openSidebar = (page: Page) => page.getByRole('button', { name: ko.admin.openSidebar })
const toast = (page: Page) => page.locator('.toast')

async function box(element: Locator) {
  await expect(element).toBeVisible()
  const { x, y, width, height } = (await element.boundingBox())!
  return { left: x, top: y, right: x + width, bottom: y + height, width, height }
}

type Box = Awaited<ReturnType<typeof box>>

const apart = (a: Box, b: Box) =>
  a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top

async function expectNoSideScroll(page: Page, where: string) {
  const [needed, given] = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement
    return [scrollWidth, clientWidth]
  })
  expect(needed, where).toBeLessThanOrEqual(given)
}

async function manyCategories(page: Page) {
  const categories = Array.from({ length: 40 }, (_, n) => ({
    id: `00000000-0000-0000-0000-0000000000${10 + n}`,
    name: `길어진 메뉴 ${n + 1}`,
    total: n,
    parent_id: null,
    created_at: '2026-12-04T10:00:00+09:00',
    children: [],
  }))
  await page.route('**/api/categories', (route) => route.fulfill({ json: { categories, total: 900, uncategorized: 7 } }))
}

async function longBlogName(page: Page) {
  await page.route('**/api/me', async (route) => {
    const reply = await route.fetch()
    await route.fulfill({ json: { ...(await reply.json()), blog_name: LONG_NAME } })
  })
}

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }))

test('편 메뉴는 작업실이라 적고 갈 곳을 차례로 두며, 아래쪽에 글쓰기 한 줄과 프로필과 휴지통 줄이 있다', async ({ page }) => {
  await page.setViewportSize(wide)
  await logIn(page)
  await page.goto('/admin/home')
  const menu = studioMenu(page)
  const category = `메뉴에 놓일 곳 ${thisRun}`
  await createCategory(page, category)
  await page.reload()
  const inTree = menu.locator('.tree').getByText(category, { exact: true })
  await expect(inTree).toBeVisible()
  await expect(menu.locator('.side-row:not(.tree *) .name')).toHaveText([
    ko.home.title,
    ko.posts.search.title,
    ko.posts.title,
    ko.postEdit.category.none,
    ko.memory.title,
  ])
  expect((await box(menu.locator('.tree'))).top).toBeGreaterThan(
    (await box(menu.getByRole('link', { name: ko.memory.title, exact: true }))).bottom,
  )
  await expect(menu.getByRole('button', { name: ko.reader.openBlog })).toHaveCount(0)

  const side = await box(menu)
  const write = await box(writeButton(page))
  const account = await box(accountButton(page))
  const trash = await box(trashLink(page))
  expect(write.top).toBeGreaterThan(side.bottom - 130)
  expect(write.bottom).toBeLessThanOrEqual(account.top)
  expect(write.width).toBeGreaterThan(side.width - 32)
  expect(trash.top).toBe(account.top)
  expect(trash.left).toBeGreaterThanOrEqual(account.right)
  expect(side.bottom - trash.bottom).toBeLessThan(16)
  const lastRow = menu.locator('.side-last')
  await expect(lastRow.locator('a, button')).toHaveCount(2)
  await expect(lastRow.locator('.lucide')).toHaveCount(1)
  await expect(lastRow).toHaveText(new RegExp(`^.?${E2E.blogName}$`))

  await menu.getByRole('link', { name: ko.admin.workroom, exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
})

test('맨 아래 줄의 휴지통 아이콘은 이름과 풍선말이 있고 손가락으로 누를 만하며, 휴지통에 있는 동안 지금 있는 곳이다', async ({
  page,
}) => {
  await logIn(page)
  for (const { width, folded } of [
    { width: 1280, folded: false },
    { width: 1280, folded: true },
    { width: 390, folded: false },
  ]) {
    const where = `${width}px ${folded ? '접음' : '폄'}`
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/admin/posts')
    if (folded) await page.getByRole('button', { name: ko.admin.closeSidebar }).click()
    if (width < 960) await openSidebar(page).click()
    const trash = trashLink(page)
    const { width: across, height } = await box(trash)
    expect(Math.min(across, height), where).toBeGreaterThanOrEqual(FINGER)
    await expect(trash, where).toHaveText('')
    await expect(trash, where).not.toHaveAttribute('aria-current')
    await trash.hover()
    const hint = folded
      ? await trash.evaluate((link) => {
          const { content, opacity } = getComputedStyle(link, '::after')
          return opacity === '1' && content
        })
      : await trash.getAttribute('title')
    expect(hint, where).toContain(ko.trash.title)
    await trash.click()
    await expect(page.getByRole('heading', { level: 1, name: ko.trash.title }), where).toBeVisible()
    if (width < 960) await openSidebar(page).click()
    await expect(trash, where).toHaveAttribute('aria-current', 'page')
    await expect(trash, where).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    if (folded) await openSidebar(page).click()
  }
})

test('블로그 보기는 계정 메뉴의 첫 항목이고, 편 메뉴와 접은 메뉴와 좁은 화면에서 블로그를 덧씌운다', async ({ page }) => {
  await logIn(page)
  for (const { width, folded } of [
    { width: 1280, folded: false },
    { width: 1280, folded: true },
    { width: 390, folded: false },
  ]) {
    const where = `${width}px ${folded ? '접음' : '폄'}`
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/admin/posts')
    if (folded) await page.getByRole('button', { name: ko.admin.closeSidebar }).click()
    await openAccountMenu(page)
    await expect(page.getByRole('menuitem'), where).toHaveText([
      ko.reader.openBlog,
      ko.admin.settings,
      /모드$/,
      ko.admin.logout,
    ])
    await page.getByRole('menuitem').first().click()
    await expect((await readerPage(page)).getByRole('heading', { level: 1 }), where).toBeVisible()
    const address = readerView(page).locator('.blog-address')
    await expect(address, where).toHaveAttribute('target', '_blank')
    const opening = page.context().waitForEvent('page')
    await address.click()
    const opened = await opening
    await expect(opened, where).toHaveURL(/^http:\/\/[^/]+\/$/)
    await opened.close()
    await backToWorkroom(page)
  }
})

test('자판으로 계정 메뉴에서 블로그를 열고 닫으면 초점이 프로필로 돌아온다', async ({ page }) => {
  await page.setViewportSize(wide)
  await logIn(page)
  await page.goto('/admin/posts')
  await accountButton(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem', { name: ko.reader.openBlog })).toBeFocused()
  await page.keyboard.press('Enter')
  await readerPage(page)
  await backToWorkroom(page)
  await expect(accountButton(page)).toBeFocused()
})

test('카테고리가 많고 블로그 이름이 길어도 아래쪽 줄은 제자리에 있고 휴지통이 밀려나지 않는다', async ({ page }) => {
  await logIn(page)
  await manyCategories(page)
  await longBlogName(page)
  for (const width of [1280, 960, 390, 320]) {
    const where = `${width}px`
    await page.setViewportSize({ width, height: 640 })
    await page.goto('/admin/posts')
    const menu = studioMenu(page)
    if (width < 960) await openSidebar(page).click()
    const account = menu.getByRole('button', { name: LONG_NAME })
    const before = [await box(account), await box(trashLink(page))]
    await menu.getByRole('link', { name: '길어진 메뉴 40' }).scrollIntoViewIfNeeded()
    expect([await box(account), await box(trashLink(page))], where).toEqual(before)
    const side = await box(menu)
    for (const row of before) {
      expect(row.bottom, where).toBeLessThanOrEqual(640)
      expect(row.right, where).toBeLessThanOrEqual(side.right)
    }
    expect(before[0].right, where).toBeLessThanOrEqual(before[1].left)
    expect(before[1].width, where).toBeGreaterThanOrEqual(FINGER)
    expect(
      await account.locator('.name').evaluate((name) => name.scrollWidth > name.clientWidth && name.clientHeight < 30),
      where,
    ).toBe(true)
    const last = await box(menu.getByRole('link', { name: '길어진 메뉴 40' }))
    if (width >= 960) {
      const write = await box(writeButton(page))
      expect(write.bottom, where).toBeLessThanOrEqual(before[0].top)
      expect(last.bottom, where).toBeLessThanOrEqual(write.top)
    } else {
      await expect(writeButton(page), where).toHaveCount(0)
      expect(last.bottom, where).toBeLessThanOrEqual(before[0].top)
    }
    await expectNoSideScroll(page, where)
  }
})

test('접은 아이콘 줄도 같은 차례이고, 아래쪽은 글쓰기와 휴지통과 프로필이다', async ({ page }) => {
  await page.setViewportSize(wide)
  await logIn(page)
  await page.goto('/admin/posts')
  await page.getByRole('button', { name: ko.admin.closeSidebar }).click()
  const rail = studioMenu(page)
  const names = await rail.locator('a, button').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')))
  expect(names).toEqual([
    ko.admin.openSidebar,
    ko.home.title,
    ko.posts.search.title,
    ko.posts.title,
    ko.postEdit.category.none,
    ko.memory.title,
    ko.categories.title,
    ko.posts.new,
    ko.trash.title,
    ko.admin.account.replace('{{name}}', E2E.blogName),
  ])
  const write = await box(writeButton(page))
  expect(write.top).toBeGreaterThan(wide.height - 170)
  expect(write.width).toBe(write.height)
  await expect(writeButton(page)).toHaveCSS('border-radius', /50%|\d{2,}px/)
})

test('어느 너비에서나 글쓰기 단추는 하나이고, 보던 카테고리로 시작한다', async ({ page }) => {
  await logIn(page)
  const name = `글쓰기를 시작할 곳 ${thisRun}`
  const category = await createCategory(page, name)
  for (const { width, folded } of [
    { width: 1280, folded: false },
    { width: 1280, folded: true },
    { width: 960, folded: false },
    { width: 959, folded: false },
    { width: 390, folded: false },
    { width: 320, folded: false },
  ]) {
    const where = `${width}px ${folded ? '접음' : '폄'}`
    await page.setViewportSize({ width, height: 800 })
    for (const address of ['home', 'posts', 'trash', 'memory', 'settings', `posts?category=${category}`]) {
      await page.goto(`/admin/${address}`)
      const fold = page.getByRole('button', { name: ko.admin.closeSidebar })
      if (width >= 960 && folded !== (await openSidebar(page).isVisible())) await (folded ? fold : openSidebar(page)).click()
      await expect(writeButton(page), `${where} ${address}`).toHaveCount(1)
      await expect(page.getByRole('banner').getByRole('button', { name: ko.posts.new })).toHaveCount(0)
      await expectNoSideScroll(page, `${where} ${address}`)
      if (width >= 960) continue
      await expect(page.getByRole('banner').getByRole('button', { name: ko.posts.search.title })).toBeVisible()
      const write = await box(writeButton(page))
      expect(width - write.right, where).toBe(16)
      expect(800 - write.bottom, where).toBe(16)
      expect(write.height, where).toBeGreaterThanOrEqual(FINGER)
      await expect(writeButton(page)).toHaveText(ko.posts.new)
    }
    await writeButton(page).click()
    await expect(page, where).toHaveURL(/\/admin\/posts\/[0-9a-f-]{36}\?category=/)
    await expect(page.getByRole('combobox', { name: ko.postEdit.category.label, exact: true }), where).toHaveText(name)
  }
})

test('떠 있는 글쓰기는 글자를 쓰는 화면, 글을 고르는 동안, 메뉴나 창이나 독자 화면이 열린 동안에는 없다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await logIn(page)
  const id = await createPost(page, `떠 있는 단추를 볼 글 ${thisRun}`, [paragraph('본문')])
  const path = `떠있는단추-${thisRun}.md`
  const made = await page.request.put(`/api/memory/${encodeURIComponent(path)}`, { headers, data: { body: '' } })
  expect(made.ok(), await made.text()).toBe(true)
  const write = writeButton(page)

  await page.goto(`/admin/posts/${id}`)
  await expect(page.getByRole('textbox', { name: ko.postEdit.body })).toBeVisible()
  await expect(write).toHaveCount(0)
  await page.goto(`/admin/memory/${encodeURIComponent(path)}`)
  await expect(page.getByRole('main')).toContainText(thisRun)
  await expect(write).toHaveCount(0)

  await page.goto('/admin/posts')
  await expect(write).toBeVisible()
  await openSidebar(page).click()
  await expect(accountButton(page)).toBeVisible()
  await expect(write).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(write).toBeVisible()

  await page.getByRole('button', { name: ko.posts.search.title }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.locator('.write')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(write).toBeVisible()

  const pick = page.getByRole('button', { name: ko.posts.pick.start, exact: true })
  await pick.click()
  await expect(page.locator('[data-picking]')).toBeVisible()
  await expect(write).toHaveCount(0)
  await page.getByRole('checkbox').first().check()
  await expect(page.getByRole('toolbar', { name: ko.posts.decide.label })).toBeVisible()
  await expect(write).toHaveCount(0)
  await pick.click()
  await expect(write).toBeVisible()

  await seeBlog(page)
  await expect(page.locator('.write')).toBeHidden()
  await backToWorkroom(page)
  await expect(write).toBeVisible()
})

test('목록을 끝까지 내리면 마지막 줄이 떠 있는 글쓰기에 가리지 않는다', async ({ page }) => {
  await logIn(page)
  const category = await createCategory(page, `끝까지 내릴 곳 ${thisRun}`)
  for (let n = 1; n <= 14; n += 1) await createPost(page, `끝까지 내릴 글 ${n}`, [paragraph('본문')], category)
  for (const width of [320, 390, 959]) {
    await page.setViewportSize({ width, height: 640 })
    for (const view of ['', '&grid=true']) {
      await page.goto(`/admin/posts?category=${category}${view}`)
      const last = page.getByRole('main').locator('.rows > li, .cards > li').last()
      await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(14)
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await expect.poll(async () => (await box(last)).bottom).toBeLessThanOrEqual(640)
      expect((await box(last)).bottom, `${width}px ${view}`).toBeLessThanOrEqual((await box(writeButton(page))).top)
    }
  }
})

test('지운 글의 알림이 뜨면 떠 있는 글쓰기는 그 위로 비켜 서고, 알림이 사라지면 돌아온다', async ({ page }) => {
  await logIn(page)
  for (const width of [320, 390, 700, 959]) {
    await page.setViewportSize({ width, height: 800 })
    const id = await createPost(page, `알림을 띄울 글의 제목은 조금 길다 ${thisRun}`, [paragraph('본문')])
    await page.goto(`/admin/posts/${id}`)
    await pickFromPostMenu(page, ko.postEdit.delete.button)
    const undo = toast(page).getByRole('button', { name: ko.common.undo })
    await expect(undo).toBeVisible()
    const [write, words] = [await box(writeButton(page)), await box(toast(page))]
    expect(write.bottom, `${width}px`).toBeLessThan(words.top)
    await undo.click()
    await expect(toast(page)).toContainText(ko.trash.undone)
    expect(apart(await box(writeButton(page)), await box(toast(page))), `${width}px`).toBe(true)
    await expect(toast(page)).toHaveCount(0)
    expect(800 - (await box(writeButton(page))).bottom, `${width}px`).toBe(16)
  }
})

test('좁은 화면에서 연 메뉴의 맨 아래 줄을 알림이 덮지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await logIn(page)
  const id = await createPost(page, `메뉴 위로 올릴 알림 ${thisRun}`, [paragraph('본문')])
  await page.goto(`/admin/posts/${id}`)
  await pickFromPostMenu(page, ko.postEdit.delete.button)
  await expect(toast(page)).toBeVisible()
  await openSidebar(page).click()
  const words = await box(toast(page))
  expect(words.bottom).toBeLessThanOrEqual((await box(accountButton(page))).top)
  expect(words.bottom).toBeLessThanOrEqual((await box(trashLink(page))).top)
})

test('휴대폰 아래쪽의 안전 영역만큼 떠 있는 글쓰기와 알림과 메뉴의 맨 아래 줄이 올라간다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await logIn(page)
  const id = await createPost(page, `안전 영역에서 지울 글 ${thisRun}`, [paragraph('본문')])
  const browser = await page.context().newCDPSession(page)
  await browser.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } })
  await page.goto('/admin/posts')
  expect(800 - (await box(writeButton(page))).bottom).toBe(16 + 34)
  await openSidebar(page).click()
  expect(800 - (await box(trashLink(page))).bottom).toBeGreaterThanOrEqual(34)
  await page.goto(`/admin/posts/${id}`)
  await pickFromPostMenu(page, ko.postEdit.delete.button)
  expect(800 - (await box(toast(page))).bottom).toBeGreaterThanOrEqual(34)
  expect((await box(writeButton(page))).bottom).toBeLessThan((await box(toast(page))).top)
})

test('휴지통에서 펼친 긴 글의 꺼내기와 비우기를 떠 있는 글쓰기가 가리지 않는다', async ({ page }) => {
  await logIn(page)
  const title = `길게 펼칠 글 ${thisRun}`
  const lines = Array.from({ length: 40 }, (_, n) => paragraph(`${n + 1}번째 문단`))
  const id = await createPost(page, title, lines)
  expect((await page.request.delete(`/api/posts/${id}`, { headers })).status()).toBe(204)
  for (const width of [320, 390, 959]) {
    await page.setViewportSize({ width, height: 640 })
    await page.goto('/admin/trash')
    await page.getByRole('button', { name: title, exact: true }).click()
    await expect(page.locator('.trash-reading .post-body')).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, 200))
    const write = await box(writeButton(page))
    for (const part of await page.locator('.trash-doing > *').all())
      expect(apart(await box(part), write), `${width}px ${await part.textContent()}`).toBe(true)
  }
})

test('글을 만들지 못하면 편 메뉴, 접은 메뉴, 좁은 화면 어디서나 까닭이 보이고 다시 누를 수 있다', async ({ page }) => {
  await logIn(page)
  for (const { width, folded } of [
    { width: 1280, folded: false },
    { width: 1280, folded: true },
    { width: 320, folded: false },
  ]) {
    const where = `${width}px ${folded ? '접음' : '폄'}`
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/admin/posts')
    if (folded) await page.getByRole('button', { name: ko.admin.closeSidebar }).click()
    const refuse = '**/api/posts'
    await page.route(refuse, (route) => (route.request().method() === 'POST' ? route.abort() : route.fallback()))
    await writeButton(page).click()
    const why = page.getByText(ko.common.networkError)
    await expect(why, where).toBeVisible()
    const words = await box(why)
    expect(words.left, where).toBeGreaterThanOrEqual(0)
    expect(words.right, where).toBeLessThanOrEqual(width)
    expect(words.width, where).toBeGreaterThan(100)
    expect(apart(words, await box(writeButton(page))), where).toBe(true)
    await page.unroute(refuse)
    await writeButton(page).click()
    await expect(page, where).toHaveURL(/\/admin\/posts\/[0-9a-f-]{36}$/)
  }
})

test('인터넷이 끊겼을 때도 글쓰기는 멈춰 있지 않고 까닭을 알린다', async ({ page }) => {
  await page.setViewportSize(wide)
  await logIn(page)
  await page.goto('/admin/posts')
  await expect(writeButton(page)).toBeVisible()
  await page.context().setOffline(true)
  await writeButton(page).click()
  await expect(page.getByText(ko.common.networkError)).toBeVisible()
  await expect(writeButton(page)).toBeEnabled()
  await page.context().setOffline(false)
})

test('아래쪽 줄은 자판으로 차례대로 가고 초점 테두리가 보이며, 밝은 바탕과 어두운 바탕에서 대비가 기준을 넘는다', async ({
  page,
}) => {
  await logIn(page)
  const outlined = (element: Locator) =>
    element.evaluate((one) => {
      const { outlineStyle, outlineWidth } = getComputedStyle(one)
      return outlineStyle === 'solid' && parseFloat(outlineWidth) >= 2
    })
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const { width, folded } of [
      { width: 1280, folded: false },
      { width: 1280, folded: true },
      { width: 390, folded: false },
    ]) {
      const where = `${colorScheme} ${width}px ${folded ? '접음' : '폄'}`
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/admin/trash')
      const fold = page.getByRole('button', { name: ko.admin.closeSidebar })
      if (width >= 960 && folded !== (await openSidebar(page).isVisible())) await (folded ? fold : openSidebar(page)).click()
      expect(await textContrast(writeButton(page)), where).toBeGreaterThanOrEqual(TEXT_CONTRAST)
      if (width < 960) {
        await page.keyboard.press('Tab')
        await writeButton(page).focus()
        expect(await outlined(writeButton(page)), where).toBe(true)
        await openSidebar(page).click()
        await page.keyboard.press('Tab')
        await accountButton(page).focus()
      } else {
        await page.keyboard.press('Tab')
        await writeButton(page).focus()
        expect(await outlined(writeButton(page)), where).toBe(true)
        await page.keyboard.press('Tab')
      }
      const [first, second] = folded ? [trashLink(page), accountButton(page)] : [accountButton(page), trashLink(page)]
      await expect(first, where).toBeFocused()
      expect(await outlined(first), where).toBe(true)
      await page.keyboard.press('Tab')
      await expect(second, where).toBeFocused()
      expect(await outlined(second), where).toBe(true)
      expect(await textContrast(trashLink(page)), where).toBeGreaterThanOrEqual(ICON_CONTRAST)
      if (!folded) expect(await textContrast(accountButton(page).locator('.name')), where).toBeGreaterThanOrEqual(TEXT_CONTRAST)
      await page.goto('/admin/posts')
      if (width < 960) await openSidebar(page).click()
      await expect(trashLink(page)).not.toHaveAttribute('aria-current')
      expect(await textContrast(trashLink(page)), where).toBeGreaterThanOrEqual(ICON_CONTRAST)
    }
  }
})
