import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createPost, logIn, paragraph, pickFromAccountMenu, savedBlocks } from './studio.ts'

const { toolbar, blocks, table, link } = ko.postEdit
const editorBody = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.body })
const formatting = (page: Page) => page.getByRole('toolbar', { name: toolbar.label })
const tool = (page: Page, name: string) => formatting(page).getByRole('button', { name, exact: true })

async function openPostWith(page: Page, lines: string[]): Promise<string> {
  await logIn(page)
  const id = await createPost(page, '서식 고르기', lines.map(paragraph))
  await page.goto(`/admin/posts/${id}`)
  await expect(editorBody(page)).toBeVisible()
  return id
}

test.describe('마우스를 쓰는 컴퓨터에서', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false })

  test('서식은 글자를 고를 때만 그 위에 뜨고, 다른 곳을 누르면 사라진다', async ({ page }) => {
    await openPostWith(page, ['첫 줄', '낱말'])
    await editorBody(page).getByText('첫 줄').click()
    await expect(formatting(page)).toHaveCount(0)

    const word = editorBody(page).getByText('낱말')
    await word.dblclick()
    await expect(formatting(page)).toBeInViewport({ ratio: 1 })
    const [bar, line] = [await formatting(page).boundingBox(), await word.boundingBox()]
    expect(bar!.y + bar!.height).toBeLessThanOrEqual(line!.y)

    await page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true }).click()
    await expect(formatting(page)).toHaveCount(0)
  })

  test('고른 글자를 굵게 하고 링크를 걸고, 그 줄을 다른 블록으로 바꾼다', async ({ page }) => {
    const id = await openPostWith(page, ['낱말'])
    await editorBody(page).getByText('낱말').dblclick()
    await tool(page, toolbar.bold).click()
    await expect(tool(page, toolbar.bold)).toHaveAttribute('aria-pressed', 'true')

    await tool(page, toolbar.link).click()
    const chosen = editorBody(page).locator('.kept-selection')
    await expect(chosen).toHaveText('낱말')
    await expect
      .poll(async () => {
        const [bar, word] = [await formatting(page).boundingBox(), await chosen.boundingBox()]
        return bar!.y + bar!.height <= word!.y
      })
      .toBe(true)
    await page.getByRole('textbox', { name: link.address }).fill('example.com')
    await page.keyboard.press('Enter')
    await expect(editorBody(page).getByRole('link', { name: '낱말' })).toHaveAttribute('href', 'https://example.com')

    const opener = await tool(page, toolbar.turnInto).boundingBox()
    await tool(page, toolbar.turnInto).click()
    const choices = await page.getByRole('menu').boundingBox()
    expect(Math.abs(choices!.x - opener!.x)).toBeLessThan(8)
    await page.getByRole('menuitem', { name: blocks.heading2, exact: true }).click()
    await expect(editorBody(page)).toBeFocused()
    await expect(tool(page, toolbar.turnInto)).toHaveText(blocks.heading2)
    await tool(page, toolbar.turnInto).click()
    await page.getByRole('menuitem', { name: blocks.bulletList, exact: true }).click()
    await expect(editorBody(page).locator('ul > li')).toHaveText('낱말')
    await tool(page, toolbar.turnInto).click()
    await page.getByRole('menuitem', { name: blocks.paragraph, exact: true }).click()
    await expect(editorBody(page).locator('ul')).toHaveCount(0)
    await expect
      .poll(async () => (await savedBlocks(page, id))[0])
      .toMatchObject({ type: 'paragraph', content: [{ text: '낱말', marks: [{ type: 'link' }, { type: 'bold' }] }] })
  })

  test('자판으로 고른 뒤 Tab을 누르면 서식으로 간다', async ({ page }) => {
    await openPostWith(page, ['낱말'])
    await editorBody(page).getByText('낱말').click()
    await page.keyboard.press('ControlOrMeta+a')
    await expect(formatting(page)).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(formatting(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(tool(page, toolbar.turnInto)).toBeFocused()
  })

  test('표 안을 누르면 표 도구가 표 가까이에 뜨고, 표를 떠나면 사라진다', async ({ page }) => {
    await openPostWith(page, ['표 앞', ''])
    await editorBody(page).locator(':scope > p').last().click()
    await page.keyboard.type('/표')
    await page.keyboard.press('Enter')
    const tools = page.getByRole('toolbar', { name: table.label })
    await expect(tools).toBeInViewport({ ratio: 1 })
    await tools.getByRole('button', { name: table.addRowAfter }).click()
    await expect(editorBody(page).locator('tr')).toHaveCount(4)
    await editorBody(page).getByText('표 앞').click()
    await expect(tools).toHaveCount(0)
  })
})

test('휴대폰에서는 서식이 화면 맨 아래에 늘 있다', async ({ page }) => {
  await openPostWith(page, ['낱말'])
  const bar = (await formatting(page).boundingBox())!
  expect(bar.y + bar.height).toBeCloseTo(page.viewportSize()!.height, 0)
  await editorBody(page).getByText('낱말').dblclick()
  await tool(page, toolbar.bold).click()
  await expect(editorBody(page).locator('strong')).toHaveText('낱말')
  await expect(formatting(page)).toHaveCount(1)
})

test('넓은 태블릿에서는 아래쪽 서식이 사이드바를 덮지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await openPostWith(page, ['낱말'])
  const sidebar = page.getByRole('complementary', { name: ko.admin.sidebar })
  const side = (await sidebar.boundingBox())!
  expect((await formatting(page).boundingBox())!.x).toBeGreaterThanOrEqual(side.x + side.width)
  await pickFromAccountMenu(page, ko.admin.settings)
  await expect(page).toHaveURL(/\/admin\/settings$/)
})
