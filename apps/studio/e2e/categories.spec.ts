import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'

async function logIn(page: Page) {
  await page.goto('/admin/login')
  await page.getByLabel(ko.login.password).fill(E2E.password)
  await page.getByRole('button', { name: ko.login.submit }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
}

async function create(page: Page, name: string, parent?: string) {
  if (parent) {
    await page.getByRole('button', { name: parent + ' 설정' }).click()
    await page.getByRole('button', { name: '하위 카테고리 추가' }).click()
  } else await page.getByRole('button', { name: '카테고리 추가' }).click()
  await page.getByLabel('카테고리 이름').fill(name)
  await page.getByRole('button', { name: '추가', exact: true }).click()
  await expect(page.getByRole('button', { name: name + ' 설정' })).toBeVisible()
}

test('사이드바에서 두 단계의 카테고리를 만들고 이동, 이름 변경, 삭제한다', async ({ page }) => {
  await logIn(page)
  await page.getByRole('button', { name: '사이드바 열기' }).click()
  await create(page, '개발')
  await create(page, '디자인')
  await create(page, 'Rust', '개발')
  await create(page, 'TypeScript', '개발')
  await page.getByRole('button', { name: '개발 설정' }).click()
  await expect(page.getByRole('button', { name: '삭제' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Rust 설정' }).click()
  await expect(page.getByRole('button', { name: '하위 카테고리 추가' })).toHaveCount(0)
  await page.getByLabel('상위 카테고리').selectOption({ label: '디자인' })
  await expect(page.getByRole('navigation', { name: ko.categories.title })).toHaveText(/개발.*TypeScript.*디자인.*Rust/)
  await page.getByRole('button', { name: 'Rust 설정' }).click()
  await page.getByLabel('카테고리 이름').fill('러스트')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.getByRole('button', { name: '러스트 설정' })).toBeVisible()
  await page.getByRole('button', { name: 'TypeScript 설정' }).click()
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('button', { name: '삭제' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '삭제' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'TypeScript 설정' })).toHaveCount(0)
})

test('글의 카테고리를 지정하거나 미분류로 돌릴 수 있다', async ({ page }) => {
  await logIn(page)
  await page.getByRole('button', { name: '사이드바 열기' }).click()
  await create(page, '일상')
  await create(page, '여행', '일상')
  await page.goto('/admin/posts')
  await page.getByRole('button', { name: ko.posts.new, exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/posts\/[0-9a-f-]{36}$/)
  const category = page.getByRole('combobox', { name: ko.postEdit.category.label })
  await expect(category).toHaveValue('')

  await category.selectOption({ label: '일상 › 여행' })
  await expect(page.getByRole('status')).toHaveText(ko.postEdit.save.saved)
  await page.reload()
  await expect(page.getByRole('combobox', { name: ko.postEdit.category.label }).locator('option:checked')).toHaveText(
    '일상 › 여행',
  )

  await page
    .getByRole('combobox', { name: ko.postEdit.category.label })
    .selectOption({ label: ko.postEdit.category.none })
  await expect(page.getByRole('status')).toHaveText(ko.postEdit.save.saved)
  await page.reload()
  await expect(page.getByRole('combobox', { name: ko.postEdit.category.label })).toHaveValue('')
})
