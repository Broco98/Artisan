import { expect, test } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createCategory, createPost, logIn, paragraph, pickFromAccountMenu } from './studio.ts'

test('검색은 적은 낱말이 모두 든 글을 제목, 본문, 카테고리에서 찾아 맞은 곳을 칠하고 키보드로 연다', async ({
  page,
}) => {
  await logIn(page)
  const category = await createCategory(page, '등대지기')
  const id = await createPost(page, '밤바다 일지', [paragraph(`${'앞말 '.repeat(60)}고래를 봤다.`)], category)
  await createPost(page, '고래 없는 밤바다', [paragraph('등대는 다른 글에 있다.')])

  await page.goto('/admin/posts')
  await page.getByRole('button', { name: ko.posts.search.title }).click()
  const input = page.getByRole('combobox', { name: ko.posts.search.label })
  await input.fill('고래 등대지기')
  const results = page.getByRole('listbox', { name: ko.posts.search.results }).getByRole('option')
  await expect(results).toHaveCount(1)
  await expect(results.locator('b')).toHaveText('밤바다 일지')
  await expect(results.locator('mark')).toHaveText(['고래', '등대지기'])
  await expect(page.getByRole('dialog')).toContainText(ko.posts.search.count.replace('{{count}}', '1'))
  await input.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${id}$`))
})

test('왼쪽 메뉴는 보고 있는 목록 하나만 현재 위치로 알린다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await logIn(page)
  const category = await createCategory(page, '보는 곳')
  const sidebar = page.getByRole('complementary', { name: ko.admin.sidebar })
  const current = sidebar.locator('.side-row[aria-current="page"] .name')
  for (const [address, name] of [
    ['posts', ko.posts.title],
    ['posts?grid=true', ko.posts.title],
    ['posts?category=none', ko.postEdit.category.none],
    [`posts?category=${category}`, '보는 곳'],
  ]) {
    await page.goto(`/admin/${address}`)
    await expect(current, address).toHaveText([name])
  }
})

test('관리 화면에 없는 주소를 열면 사이드바 안에서 알리고 전체 글로 나갈 수 있다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await logIn(page)
  for (const address of ['nothing', 'posts/nothing/more', 'login/more']) {
    await page.goto(`/admin/${address}`)
    await expect(page.getByRole('alert'), address).toHaveText(ko.admin.notFound)
    await expect(page.getByRole('complementary', { name: ko.admin.sidebar }), address).toBeVisible()
    await page.getByRole('main').getByRole('link', { name: ko.admin.toPosts }).click()
    await expect(page, address).toHaveURL(/\/admin\/posts$/)
    await expect(page.getByRole('heading', { name: ko.posts.title }), address).toBeVisible()
  }
})

test('로그인하지 않고 관리 화면에 없는 주소를 열면 로그인 화면으로 간다', async ({ page }) => {
  await page.goto('/admin/nothing')
  await expect(page).toHaveURL(/\/admin\/login$/)
})

test('관리 화면에서 고른 테마는 다시 열어도 남고 블로그에도 이어진다', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await logIn(page)
  await page.goto('/admin/posts')
  const root = page.locator('html')
  await expect(root).toHaveAttribute('data-theme', 'light')
  await pickFromAccountMenu(page, ko.admin.darkTheme)
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await page.goto('/')
  await expect(root).toHaveAttribute('data-theme', 'dark')
})
