import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { photoWithLocation } from './photo.ts'
import { createCategory, createPost, logIn, paragraph, publishPost } from './studio.ts'

const headers = { 'X-Artisan': '1' }

const profileWindow = (page: Page) => page.getByRole('dialog', { name: ko.home.edit })

async function openProfile(page: Page) {
  await page.goto('/admin/home')
  await page.getByRole('button', { name: ko.home.edit }).click()
  await expect(profileWindow(page)).toBeVisible()
}

async function withProfileRestored(page: Page, act: () => Promise<void>) {
  const before: unknown = await (await page.request.get('/api/blog')).json()
  try {
    await act()
  } finally {
    await page.request.put('/api/blog', { headers, data: before })
  }
}

test('프로필은 창에서 고쳐 저장해야 블로그에 보이고, 고치다 닫으면 버릴지 묻는다', async ({ page }) => {
  await logIn(page)
  await withProfileRestored(page, async () => {
    await openProfile(page)
    const dialog = profileWindow(page)
    const name = dialog.getByLabel(ko.home.name.label)
    const save = dialog.getByRole('button', { name: ko.home.save })
    const original = await name.inputValue()
    await expect(save).toBeDisabled()

    await name.fill('버릴 이름')
    await page.keyboard.press('Escape')
    const asked = page.getByRole('alertdialog')
    await asked.getByRole('button', { name: ko.common.cancel }).click()
    await expect(name).toHaveValue('버릴 이름')
    await dialog.getByRole('button', { name: ko.common.cancel }).click()
    await asked.getByRole('button', { name: ko.home.leave.button }).click()
    await expect(dialog).toHaveCount(0)
    const profile = page.getByRole('region', { name: ko.home.profile })
    await expect(profile.getByRole('heading')).toHaveText(original)

    await page.getByRole('button', { name: ko.home.edit }).click()
    await name.fill('')
    await expect(save).toBeDisabled()
    await name.fill('고친 작업실')
    await dialog.getByLabel(ko.home.description.label).fill('오늘 배운 것을 오늘 적어요\n둘째 줄')
    await dialog.getByLabel('GitHub').fill('잘못')
    await save.click()
    await expect(dialog.getByRole('alert')).toHaveText(ko.home.links.wrong)
    await dialog.getByLabel('GitHub').fill('github.com/broco')

    const now = (await (await page.request.get('/api/blog')).json()) as object
    await page.request.put('/api/blog', {
      headers,
      data: { ...now, threads_url: 'https://www.threads.net/@another-device' },
    })
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await save.click()
    await expect(page.getByText(ko.home.saved)).toBeVisible()
    await expect(dialog).toHaveCount(0)
    await expect(profile.getByRole('heading')).toHaveText('고친 작업실')

    await page.goto('/about')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('고친 작업실')
    await expect(page.getByText('오늘 배운 것을 오늘 적어요')).toBeVisible()
    await expect(page.getByRole('main').getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/broco',
    )
    await expect(page.getByRole('main').getByRole('link', { name: 'Threads' })).toBeVisible()
  })
})

test('프로필 사진은 가운데를 네모나게 잘라 올리고, 블로그와 메뉴에 보이며, 없애면 첫 글자로 돌아간다', async ({
  page,
}) => {
  await logIn(page)
  await withProfileRestored(page, async () => {
    await openProfile(page)
    const dialog = profileWindow(page)
    await dialog.locator('input[type=file]').setInputFiles({
      name: '사진.jpg',
      mimeType: 'image/jpeg',
      buffer: await photoWithLocation(page, 1200, 800),
    })
    await expect(dialog.getByRole('button', { name: ko.home.picture.change })).toBeVisible()
    await dialog.getByRole('button', { name: ko.home.save }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByRole('button', { name: ko.admin.openSidebar }).click()
    await expect(page.getByRole('complementary').locator('.side-foot img.mark')).toBeVisible()

    await page.goto('/about')
    const picture = page.getByRole('main').locator('img.mark')
    await expect(picture).toBeVisible()
    expect(await picture.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([512, 512])

    await openProfile(page)
    await dialog.getByRole('button', { name: ko.home.picture.remove }).click()
    await dialog.getByRole('button', { name: ko.home.save }).click()
    await expect(dialog).toHaveCount(0)
    await page.goto('/about')
    await expect(page.getByRole('main').locator('span.mark')).toBeVisible()
  })
})

test('프로필을 고치는 화면은 독자의 프로필처럼 숫자와 기록을 보이고, 글은 비추지 않으며 잘리지 않는다', async ({ page }) => {
  await logIn(page)
  const id = await createPost(page, '비추지 않을 글', [paragraph('본문')], await createCategory(page, '비추지 않을 곳'))
  await page.goto(`/admin/posts/${id}`)
  await publishPost(page)
  await page.goto('/about')
  const numbers = await page.getByRole('main').locator('.blog-info dd').allInnerTexts()
  await page.goto('/admin/home')
  const frame = page.getByTitle(ko.home.automaticParts)
  const mirrored = frame.contentFrame()
  await expect(mirrored.locator('.blog-info dd')).toHaveText(numbers)
  await expect(mirrored.getByRole('heading')).toHaveText(['글쓰기 기록'])
  await expect(mirrored.getByText('비추지 않을 글')).toHaveCount(0)
  await expect(page.getByRole('link', { name: ko.postEdit.publish.view })).toHaveAttribute('href', /\/about$/)
  await expect
    .poll(() =>
      frame.evaluate((element: HTMLIFrameElement) => {
        const main = element.contentDocument!.querySelector('main')!
        return Math.abs(element.clientHeight - main.getBoundingClientRect().height)
      }),
    )
    .toBeLessThan(2)
})
