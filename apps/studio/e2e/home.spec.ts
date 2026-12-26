import { expect, test } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createCategory, createPost, logIn, paragraph, publishPost } from './studio.ts'

const headers = { 'X-Artisan': '1' }

test('홈에서 고친 이름과 소개와 링크는 적용해야 블로그에 보이고, 되돌리면 처음으로 돌아간다', async ({ page }) => {
  await logIn(page)
  const before: unknown = await (await page.request.get('/api/blog')).json()
  await page.goto('/admin/home')
  const name = page.getByLabel(ko.home.name.label, { exact: true })
  const tagline = page.getByLabel(ko.home.tagline.label, { exact: true })
  const actions = page.getByRole('group', { name: ko.home.actions })
  const original = await name.inputValue()
  try {
    await name.fill('버릴 이름')
    await actions.getByRole('button', { name: ko.common.undo }).click()
    await expect(name).toHaveValue(original)
    await expect(actions.getByRole('link', { name: ko.postEdit.publish.view })).toBeVisible()

    await name.fill('')
    await expect(actions.getByRole('button', { name: ko.home.apply })).toBeDisabled()
    await name.fill('고친 작업실')
    await tagline.fill('오늘 배운 것을 오늘 적어요')
    await page.getByRole('button', { name: 'GitHub 링크' }).click()
    const address = page.getByLabel('GitHub 주소')
    await address.fill('잘못')
    await address.press('Enter')
    await expect(page.getByRole('alert')).toHaveText(ko.home.links.wrong)
    await address.fill('github.com/broco')
    await address.press('Enter')
    await expect(page.getByRole('button', { name: 'GitHub', exact: true })).toBeFocused()

    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(original)
  } finally {
    await page.request.put('/api/blog', { headers, data: before })
  }
})

test('적용한 홈은 블로그와 메뉴에 바로 보이고, 다른 화면에 다녀와도 고치던 내용이 남는다', async ({ page }) => {
  await logIn(page)
  const before: unknown = await (await page.request.get('/api/blog')).json()
  try {
    await page.goto('/admin/home')
    const name = page.getByLabel(ko.home.name.label, { exact: true })
    await name.fill('고친 작업실')
    const openSidebar = page.getByRole('button', { name: ko.admin.openSidebar })
    await openSidebar.click()
    await page.getByRole('complementary').getByRole('link', { name: new RegExp(`^${ko.posts.title}`) }).click()
    await openSidebar.click()
    await page.getByRole('complementary').getByRole('link', { name: ko.home.title, exact: true }).click()
    await expect(name).toHaveValue('고친 작업실')

    const now = (await (await page.request.get('/api/blog')).json()) as object
    await page.request.put('/api/blog', { headers, data: { ...now, tagline: '다른 기기에서 고친 소개' } })
    await page.getByRole('button', { name: ko.home.apply }).click()
    await expect(page.getByText(ko.home.applied)).toBeVisible()
    await openSidebar.click()
    await expect(page.getByRole('button', { name: '고친 작업실 메뉴' })).toBeVisible()
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('고친 작업실')
    await expect(page.getByText('다른 기기에서 고친 소개')).toBeVisible()
  } finally {
    await page.request.put('/api/blog', { headers, data: before })
  }
})

test('홈의 아래쪽은 발행한 글로 저절로 채워지고 잘리지 않는다', async ({ page }) => {
  await logIn(page)
  const id = await createPost(page, '홈에 나올 글', [paragraph('본문')], await createCategory(page, '홈에 나올 곳'))
  await page.goto(`/admin/posts/${id}`)
  await publishPost(page)
  await page.goto('/admin/home')
  const frame = page.getByTitle(ko.home.automaticParts)
  const recent = frame.contentFrame().getByRole('link', { name: /홈에 나올 글/ })
  await expect(recent).toBeVisible()
  await expect(frame.contentFrame().getByRole('heading', { level: 1 })).toHaveCount(0)
  await expect
    .poll(() =>
      frame.evaluate((element: HTMLIFrameElement) => {
        const main = element.contentDocument!.querySelector('main')!
        return Math.abs(element.clientHeight - main.getBoundingClientRect().height)
      }),
    )
    .toBeLessThan(2)
})
