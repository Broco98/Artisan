import { expect, test, type Locator, type Page } from '@playwright/test'
import { CODE_LANGUAGES, type CodeLanguage } from '../src/pages/post-edit/config/code-languages.ts'
import { ko } from '../src/shared/i18n/ko.ts'
import { textContrast } from './contrast.ts'
import { E2E } from './env.ts'

const headers = { 'X-Artisan': '1' }

type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string }

const code = (language: string, text: string): Node => ({
  type: 'codeBlock',
  attrs: { language },
  content: [{ type: 'text', text }],
})

const RUST = 'fn main() {\n    let s = "글"; // 주석\n}'

const SAMPLE_BY_LANGUAGE: Record<CodeLanguage, string> = {
  bash: 'echo "hi" # 끝',
  c: 'int main(void) { return 0; }',
  cpp: '#include <vector>',
  csharp: 'public class Post {}',
  css: 'a { color: red; }',
  diff: '+ 더한 줄',
  go: 'func main() {}',
  html: '<b class="x">굵게</b>',
  java: 'public class Post {}',
  javascript: 'const a = 1;',
  json: '{"a": 1}',
  kotlin: 'fun main() {}',
  markdown: '# 제목',
  python: 'def main(): pass',
  ruby: 'def main; end',
  rust: 'fn main() {}',
  sql: 'SELECT 1;',
  swift: 'func main() {}',
  toml: 'a = 1',
  typescript: 'let a: number = 1',
  yaml: 'a: 1',
}

async function publishedPost(page: Page, label: string, content: Node[]): Promise<{ id: string; number: number }> {
  const loggedIn = await page.request.post('/api/session', { headers, data: { password: E2E.password } })
  expect(loggedIn.ok(), await loggedIn.text()).toBe(true)
  const category = await page.request.post('/api/categories', { headers, data: { name: `${label} 카테고리` } })
  expect(category.status(), await category.text()).toBe(201)
  const categoryId = ((await category.json()) as { id: string }).id
  const created = await page.request.post('/api/posts', { headers })
  expect(created.status()).toBe(201)
  const post = (await created.json()) as { id: string; version: number }
  const saved = await page.request.put(`/api/posts/${post.id}`, {
    headers,
    data: { title: `${label} 글`, body: { type: 'doc', content }, category_id: categoryId, version: post.version },
  })
  expect(saved.status(), await saved.text()).toBe(200)
  const published = await page.request.post(`/api/posts/${post.id}/publish`, {
    headers,
    data: { version: ((await saved.json()) as { version: number }).version },
  })
  expect(published.status(), await published.text()).toBe(200)
  return { id: post.id, number: ((await published.json()) as { number: number }).number }
}

function tokenLooks(code: Locator) {
  return code.evaluate((element) => {
    const look = (text: string) => {
      const token = [...element.querySelectorAll('span')].find((span) => span.textContent?.trim() === text)
      if (!token) return null
      const style = getComputedStyle(token)
      return `${style.color} ${style.fontStyle}`
    }
    return { keyword: look('let'), string: look('"글"'), comment: look('// 주석') }
  })
}

function coloredCodeBlocks(page: Page, root: string) {
  return page.evaluate(
    (root) =>
      [...document.querySelectorAll(`${root} [data-code-block]`)].filter((block) =>
        block.querySelector('pre code [class^="hl-"]'),
      ).length,
    root,
  )
}

test('자바스크립트를 끈 브라우저에서도 Rust 코드 블록의 키워드, 문자열, 주석이 테마에 맞는 색으로 보인다', async ({
  page,
  browser,
  baseURL,
}) => {
  const post = await publishedPost(page, '스크립트 없는 색칠', [code('rust', RUST)])
  const expected = {
    light: { keyword: 'rgb(143, 70, 80) normal', string: 'rgb(56, 105, 90) normal', comment: 'rgb(105, 105, 100) italic' },
    dark: {
      keyword: 'rgb(221, 166, 171) normal',
      string: 'rgb(163, 205, 189) normal',
      comment: 'rgb(166, 166, 160) italic',
    },
  }

  for (const colorScheme of ['light', 'dark'] as const) {
    const noScript = await browser.newContext({ baseURL, javaScriptEnabled: false, colorScheme })
    const reader = await noScript.newPage()
    await reader.goto(`/posts/${post.number}`)

    expect(await tokenLooks(reader.locator('main pre code'))).toEqual(expected[colorScheme])
    await noScript.close()
  }
})

test('글쓰기 화면의 코드 블록도 공개 글과 같은 색으로 칠하고, 언어를 바꾸면 바로 다시 칠한다', async ({ page }) => {
  const post = await publishedPost(page, '글쓰기 색칠', [code('rust', RUST)])
  await page.goto(`/posts/${post.number}`)
  const published = await tokenLooks(page.locator('main pre code'))

  await page.goto(`/admin/posts/${post.id}`)
  const editorCode = page.getByRole('textbox', { name: ko.postEdit.body }).locator('pre code')
  const language = page.getByRole('combobox', { name: ko.postEdit.code.language })
  await expect(editorCode).toHaveText(RUST)

  await expect.poll(() => tokenLooks(editorCode)).toEqual(published)
  await language.selectOption('')
  await expect(editorCode.locator('[class^="hl-"]')).toHaveCount(0)
  await language.selectOption('rust')
  await expect.poll(() => tokenLooks(editorCode)).toEqual(published)
  await expect(editorCode).toHaveText(RUST)
})

test('글쓰기 화면과 미리보기의 코드는 바탕과 4.5:1 이상이고, 미리보기 제목에 링크 기호가 없다', async ({ page }) => {
  const inlineCode = { type: 'text', text: 'sessions', marks: [{ type: 'code' }] }
  const post = await publishedPost(page, '코드 대비', [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: '제목' }] },
    { type: 'paragraph', content: [inlineCode] },
    code('rust', RUST),
  ])
  await page.goto(`/admin/posts/${post.id}`)
  const editor = page.getByRole('textbox', { name: ko.postEdit.body })
  await expect(editor.locator('.hl-keyword').first()).toBeVisible()

  const expectReadable = async (body: Locator) => {
    for (const text of ['p code', 'pre code', '.hl-keyword', '.hl-string', '.hl-comment'])
      expect(await textContrast(body.locator(text).first()), text).toBeGreaterThanOrEqual(4.5)
  }
  await expectReadable(editor)
  await page.getByRole('button', { name: ko.postEdit.preview.button }).click()
  const preview = page.getByRole('dialog').locator('.post-body')
  await expect(preview.locator('.hl-keyword').first()).toBeVisible()
  await expectReadable(preview)
  await expect(preview.getByRole('heading', { name: '제목' })).toBeVisible()
  await expect(preview.locator('[data-anchor]')).toBeHidden()
})

test('글쓰기 화면에서 고를 수 있는 언어는 모두 공개 글과 글쓰기 화면에서 칠해진다', async ({ page }) => {
  const post = await publishedPost(
    page,
    '모든 언어 색칠',
    CODE_LANGUAGES.map((language) => code(language, SAMPLE_BY_LANGUAGE[language])),
  )

  await page.goto(`/posts/${post.number}`)
  expect(await coloredCodeBlocks(page, 'main')).toBe(CODE_LANGUAGES.length)

  await page.goto(`/admin/posts/${post.id}`)
  await expect(page.getByRole('textbox', { name: ko.postEdit.body }).locator('pre code')).toHaveCount(
    CODE_LANGUAGES.length,
  )
  await expect.poll(() => coloredCodeBlocks(page, '.post-body')).toBe(CODE_LANGUAGES.length)
})
