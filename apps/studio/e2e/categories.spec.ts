import { devices, expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { E2E } from './env.ts'
import { createCategory, createPost, paragraph, pick } from './studio.ts'

async function logIn(page: Page) {
  await page.goto('/admin/login')
  await page.getByLabel(ko.login.password).fill(E2E.password)
  await page.getByRole('button', { name: ko.login.submit }).click()
  await expect(page).toHaveURL(/\/admin\/posts$/)
}

async function openEditor(page: Page) {
  await page.getByRole('button', { name: ko.admin.openSidebar }).click()
  await page.getByRole('button', { name: ko.categories.edit }).click()
  const editor = page.getByRole('dialog', { name: ko.categories.edit })
  await expect(editor).toBeVisible()
  return editor
}

test('휴대폰의 카테고리 편집 창에서 만들고, 넣고, 이름을 바꾸고, 되돌리고, 확인을 거쳐 지운다', async ({ page }) => {
  await logIn(page)
  const editor = await openEditor(page)
  const button = (name: string) => editor.getByRole('button', { name, exact: true })
  const names = editor.locator('.edit-list .name')
  const newName = editor.getByLabel(ko.categories.newLabel)
  const add = button(ko.categories.new)
  await expect(add.or(newName)).toBeVisible()
  if (await add.isVisible()) await add.click()
  await expect(newName).toBeFocused()
  for (const name of ['개발', '디자인']) {
    await newName.fill(name)
    await newName.press('Enter')
    await expect(names.filter({ hasText: name })).toBeVisible()
  }
  await newName.fill('개발')
  await newName.press('Enter')
  await expect(editor.getByRole('alert')).toHaveText(ko.categories.takenAtRoot)

  await button('개발에 하위 카테고리 추가').click()
  await expect(newName).toHaveCount(0)
  for (const name of ['Rust', 'TypeScript']) {
    await editor.getByLabel(ko.categories.childName).fill(name)
    await page.keyboard.press('Enter')
    await expect(names.filter({ hasText: name })).toBeVisible()
  }
  await page.keyboard.press('Escape')
  await expect(editor.getByLabel(ko.categories.childName)).toHaveCount(0)
  await expect(editor).toBeVisible()
  await expect(button('Rust에 하위 카테고리 추가')).toHaveCount(0)

  await button('Rust 이름 바꾸기').click()
  await editor.getByLabel(ko.categories.name, { exact: true }).fill('러스트')
  await page.keyboard.press('Enter')
  await expect(names.filter({ hasText: '러스트' })).toBeVisible()
  await editor.getByRole('button', { name: ko.common.undo }).click()
  await expect(names.filter({ hasText: 'Rust' })).toBeVisible()

  await button('개발 지우기').click()
  const asked = page.getByRole('alertdialog')
  await expect(asked).toContainText(ko.categories.delete.hasChildren)
  await expect(asked.getByRole('button')).toHaveText([ko.common.understood])
  await asked.getByRole('button').click()

  await button('TypeScript 지우기').click()
  await asked.getByRole('button', { name: ko.common.cancel }).click()
  await expect(names.filter({ hasText: 'TypeScript' })).toBeVisible()
  await button('TypeScript 지우기').click()
  await asked.getByRole('button', { name: ko.categories.delete.button }).click()
  await expect(names.filter({ hasText: 'TypeScript' })).toHaveCount(0)
  await page.reload()
  await expect((await openEditor(page)).locator('.edit-list .name')).toContainText(['개발', 'Rust', '디자인'])
})

test('이름에 빗금을 쓰면 만들지도 바꾸지도 않고 까닭을 그 자리에서 알린다', async ({ page }) => {
  await logIn(page)
  await createCategory(page, '빗금 없는 이름')
  await page.reload()
  const editor = await openEditor(page)
  const names = editor.locator('.edit-list .name')
  const add = editor.getByRole('button', { name: ko.categories.new, exact: true })
  const newName = editor.getByLabel(ko.categories.newLabel)
  await expect(names.filter({ hasText: '빗금 없는 이름' })).toBeVisible()
  if (await add.isVisible()) await add.click()
  await newName.fill('읽기/쓰기')
  await newName.press('Enter')
  await expect(editor.getByRole('alert')).toHaveText(ko.categories.slashInName)
  await expect(newName).toHaveValue('읽기/쓰기')
  await newName.press('Escape')

  await editor.getByRole('button', { name: '빗금 없는 이름 이름 바꾸기' }).click()
  await editor.getByLabel(ko.categories.name, { exact: true }).fill('빗금/있는 이름')
  await page.keyboard.press('Enter')
  await expect(editor.getByRole('alert')).toHaveText(ko.categories.slashInName)
  await page.keyboard.press('Escape')
  await expect(names.filter({ hasText: '빗금 없는 이름' })).toBeVisible()
  await expect(names.filter({ hasText: '/' })).toHaveCount(0)
})

test('새 카테고리 단추는 이름 칸으로 바뀌고, 알림은 커서가 그 자리에 있어도 저절로 사라진다', async ({
  browser,
  baseURL,
}) => {
  const computer = await browser.newContext({ ...devices['Desktop Chrome'], baseURL })
  const page = await computer.newPage()
  await logIn(page)
  await page.getByRole('button', { name: ko.categories.edit }).click()
  const editor = page.getByRole('dialog', { name: ko.categories.edit })
  const add = editor.getByRole('button', { name: ko.categories.new, exact: true })
  const name = editor.getByLabel(ko.categories.newLabel)
  await expect(add.or(name)).toBeVisible()
  if (await add.isVisible()) await add.click()
  const box = (await editor.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 90)
  await name.fill('잠깐 보일 알림')
  await name.press('Enter')
  const toast = editor.locator('.toast')
  await expect(toast).toBeVisible()
  await expect(name).toHaveValue('')
  await expect(toast).toHaveCount(0, { timeout: 6_000 })
  await name.press('Escape')
  await expect(add).toBeFocused()
  await computer.close()
})

for (const late of [false, true]) {
  test(`카테고리가 없으면 편집 창은 ${late ? '목록을 늦게 받아도' : '열자마자'} 이름을 적게 한다`, async ({ page }) => {
    await logIn(page)
    let answer = () => {}
    const asked = new Promise<void>((resolve) => (answer = resolve))
    if (!late) answer()
    await page.route('**/api/categories', async (route) => {
      await asked
      await route.fulfill({ json: { categories: [], total: 0, uncategorized: 0 } })
    })
    const loaded = page.waitForResponse('**/api/categories')
    await page.goto('/admin/posts')
    if (!late) await loaded
    const editor = await openEditor(page)
    const name = editor.getByLabel(ko.categories.newLabel)
    if (late) await expect(name).toHaveCount(0)
    answer()
    await expect(name).toBeFocused()
  })
}

test('카테고리 편집 창의 글 수와 단추는 하위 줄에서도, 자릿수가 달라도 같은 세로선에 놓인다', async ({ page }) => {
  await logIn(page)
  const category = (id: string, count: number, parent_id: string | null, children: object[] = []) => ({
    id,
    name: id,
    number: count,
    count,
    published: 0,
    parent_id,
    created_at: '2026-12-04T10:00:00+09:00',
    children,
  })
  const categories = [
    category('개발', 128, null, [category('서버', 3, '개발'), category('화면', 12, '개발')]),
    category('일상', 4, null),
  ]
  await page.route('**/api/categories', (route) => route.fulfill({ json: { categories, total: 132, uncategorized: 0 } }))
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/admin/posts')
    if (width === 390) await page.getByRole('button', { name: ko.admin.openSidebar }).click()
    await page.getByRole('button', { name: ko.categories.edit }).click()
    const editor = page.getByRole('dialog', { name: ko.categories.edit })
    const rows = editor.locator('.edit-row')
    await expect(rows).toHaveCount(4)
    for (const part of ['.tally', '[data-rename]', '.remove']) {
      const ends = await rows.locator(part).evaluateAll((found) => found.map((one) => one.getBoundingClientRect().right))
      expect(ends, `${width} ${part}`).toEqual(Array(4).fill(ends[0]))
    }
    await expect(rows.nth(1).getByRole('button')).toHaveCount(3)
  }
})

test('새로 고치기 시작하면 앞의 되돌리기는 사라지고, 되돌리기는 늘 마지막에 고친 것을 되돌린다', async ({ page }) => {
  await logIn(page)
  for (const name of ['먼저 고칠 것', '나중에 고칠 것'])
    await page.request.post('/api/categories', { headers: { 'X-Artisan': '1' }, data: { name } })
  await page.reload()
  const editor = await openEditor(page)
  const names = editor.locator('.edit-list .name')
  const undo = editor.getByRole('button', { name: ko.common.undo })
  async function rename(from: string, to: string) {
    await editor.getByRole('button', { name: `${from} 이름 바꾸기` }).click()
    await editor.getByLabel(ko.categories.name, { exact: true }).fill(to)
    await page.keyboard.press('Enter')
    await expect(names.filter({ hasText: to })).toBeVisible()
  }
  await rename('먼저 고칠 것', '먼저 고친 것')
  await expect(undo).toBeVisible()
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route('**/api/categories/*', async (route) => {
    await held
    await route.continue()
  })
  await rename('나중에 고칠 것', '나중에 고친 것')
  await expect(undo).toHaveCount(0, { timeout: 1_000 })
  answer()
  await undo.click()
  await expect(names.filter({ hasText: '나중에 고칠 것' })).toBeVisible()
  await expect(names.filter({ hasText: '먼저 고친 것' })).toBeVisible()
})

test('카테고리 편집 창의 손잡이에서 화살표로 순서와 상위 카테고리를 바꾼다', async ({ page }) => {
  await logIn(page)
  for (const name of ['자판 하나', '자판 둘'])
    await page.request.post('/api/categories', { headers: { 'X-Artisan': '1' }, data: { name } })
  await page.reload()
  const editor = await openEditor(page)
  const names = editor.locator('.edit-list .name').filter({ hasText: '자판' })
  const grip = editor.getByRole('button', { name: '자판 둘 옮기기' })
  await grip.focus()
  await page.keyboard.press('ArrowUp')
  await expect(names).toHaveText(['자판 둘', '자판 하나'])
  await expect(grip).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(names).toHaveText(['자판 하나', '자판 둘'])
  await page.keyboard.press('ArrowRight')
  await expect(editor.locator('.edit-list ul .name').filter({ hasText: '자판 둘' })).toBeVisible()
  await expect(grip).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(editor.locator('.edit-list ul .name').filter({ hasText: '자판 둘' })).toHaveCount(0)
  await editor.getByRole('button', { name: ko.common.undo }).click()
  await expect(editor.locator('.edit-list ul .name').filter({ hasText: '자판 둘' })).toBeVisible()
  await expect
    .poll(async () => {
      const tree = (await (await page.request.get('/api/categories')).json()) as {
        categories: { name: string; children: { name: string }[] }[]
      }
      return tree.categories.find(({ name }) => name === '자판 하나')?.children.map(({ name }) => name)
    })
    .toEqual(['자판 둘'])
})

test('잇달아 옮기면 앞의 저장이 끝나도 나중에 옮긴 자리와 초점이 그대로다', async ({ page }) => {
  await logIn(page)
  for (const name of ['잇달아 하나', '잇달아 둘', '잇달아 셋'])
    await page.request.post('/api/categories', { headers: { 'X-Artisan': '1' }, data: { name } })
  await page.reload()
  const editor = await openEditor(page)
  const names = editor.locator('.edit-list .name').filter({ hasText: '잇달아' })
  const grip = editor.getByRole('button', { name: '잇달아 셋 옮기기' })
  const answers: (() => void)[] = []
  await page.route('**/api/categories/*/move', async (route) => {
    await new Promise<void>((answer) => answers.push(answer))
    await route.continue()
  })
  await grip.focus()
  await page.keyboard.press('ArrowUp')
  await expect(names).toHaveText(['잇달아 하나', '잇달아 셋', '잇달아 둘'])
  await page.keyboard.press('ArrowRight')
  const inside = editor.locator('.edit-list ul .name').filter({ hasText: '잇달아 셋' })
  await expect(inside).toBeVisible()
  await expect.poll(() => answers.length).toBe(1)
  answers[0]()
  await expect.poll(() => answers.length).toBe(2)
  await expect(inside).toBeVisible({ timeout: 1 })
  await expect(grip).toBeFocused({ timeout: 1 })
  answers[1]()
  await expect(editor.getByRole('button', { name: ko.common.undo })).toBeVisible()
  await expect(inside).toBeVisible()
  await expect(grip).toBeFocused()
})

test('마우스로는 사이드바의 카테고리 메뉴에서 바로 이름을 바꾸고 하위 카테고리를 더한다', async ({ browser, baseURL }) => {
  const computer = await browser.newContext({ ...devices['Desktop Chrome'], baseURL })
  const page = await computer.newPage()
  await logIn(page)
  await page.request.post('/api/categories', { headers: { 'X-Artisan': '1' }, data: { name: '마우스' } })
  await page.reload()
  const tree = page.getByRole('navigation', { name: ko.categories.title })
  const row = (name: string) => tree.locator('.topic').filter({ hasText: name })
  await row('마우스').hover()
  await tree.getByRole('button', { name: '마우스 메뉴' }).click()
  await page.getByRole('menuitem', { name: ko.categories.rename }).click()
  const input = tree.getByLabel(ko.categories.name, { exact: true })
  await expect(input).toBeFocused()
  await input.fill('트랙패드')
  await page.getByRole('heading', { level: 1 }).click()
  await expect(row('트랙패드')).toBeVisible()
  await expect(page.locator('.toast')).toContainText(ko.categories.renamed)

  await row('트랙패드').hover()
  await tree.getByRole('button', { name: '트랙패드 메뉴' }).click()
  await page.getByRole('menuitem', { name: ko.categories.addInside }).click()
  await tree.getByLabel(ko.categories.childName).fill('제스처')
  await page.keyboard.press('Enter')
  await expect(tree.locator('.tree ul .topic').filter({ hasText: '제스처' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tree.getByLabel(ko.categories.childName)).toHaveCount(0)
  await computer.close()
})

test('글의 카테고리를 지정하거나 미분류로 돌릴 수 있다', async ({ page }) => {
  await logIn(page)
  await createCategory(page, '여행', await createCategory(page, '일상'))
  await page.goto('/admin/posts')
  await page.getByRole('button', { name: ko.posts.new, exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/posts\/[0-9a-f-]{36}$/)
  const category = page.getByRole('combobox', { name: ko.postEdit.category.label })
  await expect(category).toHaveText(ko.postEdit.category.none)

  await pick(category, '일상 › 여행')
  await expect(page.getByRole('status')).toHaveText(ko.postEdit.save.saved)
  await page.reload()
  await expect(category).toHaveText('일상 › 여행')

  await pick(category, ko.postEdit.category.none)
  await expect(page.getByRole('status')).toHaveText(ko.postEdit.save.saved)
  await page.reload()
  await expect(category).toHaveText(ko.postEdit.category.none)
})

test('글 목록의 카테고리 줄로 오가고, 글 화면의 경로는 그 글의 카테고리 목록으로 간다', async ({ page }) => {
  await logIn(page)
  const parent = await createCategory(page, '경로 위')
  const child = await createCategory(page, '경로 아래', parent)
  const id = await createPost(page, '경로가 있는 글', [paragraph('본문')], child)
  await page.goto('/admin/posts')
  const chips = page.getByRole('navigation', { name: ko.posts.chips.label })
  await chips.getByRole('link', { name: /^경로 위/ }).click()
  await expect(chips.getByRole('link')).toHaveText(['전체1', '경로 아래1'])
  await expect(chips.locator('[aria-current]')).toHaveText('전체1')

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(`/admin/posts/${id}`)
  const path = page.getByRole('navigation', { name: ko.common.path })
  await expect(path.getByRole('listitem')).toHaveText(['경로 위', '경로 아래', '경로가 있는 글'])
  await path.getByRole('link', { name: '경로 위' }).click()
  await expect(page).toHaveURL(new RegExp(`category=${parent}`))
})
