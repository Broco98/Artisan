import { expect, test, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createPost, logIn, paragraph, savedBlocks, type Doc } from './studio.ts'

const blocks = ko.postEdit.blocks
const slashMenu = (page: Page) => page.getByRole('listbox')
const editorBody = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.body })

async function openPostWith(page: Page, lines: string[]): Promise<string> {
  await logIn(page)
  const id = await createPost(page, '블록 더하기', lines.map(paragraph))
  await page.goto(`/admin/posts/${id}`)
  await editorBody(page).locator(':scope > p').last().click()
  return id
}

async function addBlock(page: Page, button: string, block: string) {
  await page.getByRole('button', { name: button, exact: true }).click()
  await page.getByRole('menuitem', { name: block, exact: true }).click()
  await expect(editorBody(page)).toBeFocused()
}

async function expectSaved(page: Page, id: string, lines: string[]) {
  const written = (block: Doc) => block.type !== 'paragraph' || !!block.content?.length
  await expect
    .poll(async () =>
      (await savedBlocks(page, id)).filter(written).map((block) => `${block.type}:${block.content?.[0]?.text ?? ''}`),
    )
    .toEqual(lines)
}

test('문장 속의 /는 글자로 남고, Enter를 눌러도 줄이 블록으로 바뀌지 않는다', async ({ page }) => {
  const id = await openPostWith(page, [''])
  for (const line of ['사과 /', '경로는 /usr', '12/25']) {
    await page.keyboard.type(line)
    await expect(editorBody(page)).toContainText(line)
    await expect(slashMenu(page)).toHaveCount(0)
    await page.keyboard.press('Enter')
  }
  await page.keyboard.type('끝')
  await expect(editorBody(page).locator(':scope > p')).toHaveText(['사과 /', '경로는 /usr', '12/25', '끝'])
  await expectSaved(page, id, [
    'paragraph:사과 /',
    'paragraph:경로는 /usr',
    'paragraph:12/25',
    'paragraph:끝',
  ])
})

test('줄 맨 앞의 / 메뉴는 띄어 쓴 이름도 찾고, 맞는 블록이 없으면 물러난다', async ({ page }) => {
  const id = await openPostWith(page, [''])
  await page.keyboard.type('/제목 1')
  await expect(slashMenu(page).getByRole('option')).toHaveCount(1)
  await page.keyboard.press('Tab')
  await expect(slashMenu(page)).toHaveCount(0)
  await page.keyboard.type('띄어 써서 고른 제목')
  await page.keyboard.press('Enter')

  await page.keyboard.type('/')
  await expect(slashMenu(page)).toBeVisible()
  await page.keyboard.type('etc/nginx')
  await expect(slashMenu(page)).toHaveCount(0)
  await page.keyboard.press('Enter')
  await page.keyboard.type('다음 줄')
  await expectSaved(page, id, [
    'heading:띄어 써서 고른 제목',
    'paragraph:/etc/nginx',
    'paragraph:다음 줄',
  ])
})

test('/ 메뉴는 고른 블록을 늘 온전히 보이게 하며 스크롤되고, 메뉴 닫기를 누르면 글을 이어 쓸 수 있다', async ({ page }) => {
  await openPostWith(page, [''])
  await page.keyboard.type('/')
  const chosen = slashMenu(page).getByRole('option', { selected: true })
  await expect(chosen).toHaveText(new RegExp(blocks.heading1))
  await expect(slashMenu(page).getByRole('option', { name: blocks.codeBlock })).not.toBeInViewport({ ratio: 1 })

  await page.keyboard.press('ArrowUp')
  await expect(chosen).toHaveText(new RegExp(blocks.codeBlock))
  await expect(chosen).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('ArrowDown')
  await expect(slashMenu(page).getByText(ko.postEdit.blockGroups.basic)).toBeInViewport({ ratio: 1 })

  await page.getByRole('button', { name: ko.postEdit.slash.close }).click()
  await expect(slashMenu(page)).toHaveCount(0)
  await page.keyboard.type('그대로 쓴다')
  await expect(editorBody(page)).toContainText('/그대로 쓴다')
})

test('도구 막대의 블록 단추는 쓰던 줄 아래에 넣고, 빈 줄은 그 블록으로 바꾼다', async ({ page }) => {
  const id = await openPostWith(page, ['쓰던 줄', '아래 줄'])
  await editorBody(page).getByText('쓰던 줄').click()
  await addBlock(page, ko.postEdit.toolbar.addBlock, blocks.blockquote)
  await page.keyboard.type('인용한 말')
  await expect(editorBody(page).locator('blockquote')).toHaveText('인용한 말')
  await expect(editorBody(page).locator(':scope > *')).toHaveText(['쓰던 줄', '인용한 말', '아래 줄'])

  await editorBody(page).getByText('아래 줄').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await addBlock(page, ko.postEdit.toolbar.addBlock, blocks.heading2)
  await page.keyboard.type('빈 줄에서 만든 제목')
  await expectSaved(page, id, [
    'paragraph:쓰던 줄',
    'blockquote:',
    'paragraph:아래 줄',
    'heading:빈 줄에서 만든 제목',
  ])
})

test.describe('마우스를 쓰는 컴퓨터에서', () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false })

  test('블록 옆의 더하기 단추는 커서가 어디에 있든 가리킨 블록 바로 아래에 넣는다', async ({ page }) => {
    const id = await openPostWith(page, ['첫 줄', '둘째 줄', '커서가 있는 줄'])
    await editorBody(page).getByText('첫 줄').hover()
    await addBlock(page, ko.postEdit.addBelow, blocks.heading3)
    await page.keyboard.type('사이에 넣은 제목')
    await expectSaved(page, id, [
      'paragraph:첫 줄',
      'heading:사이에 넣은 제목',
      'paragraph:둘째 줄',
      'paragraph:커서가 있는 줄',
    ])
  })
})
