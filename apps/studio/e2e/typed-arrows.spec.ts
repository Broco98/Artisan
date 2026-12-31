import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { createCategory, createPost, logIn, paragraph, savedBlocks, type Doc } from './studio.ts'

const words = ko.postEdit
const body = (page: Page) => page.getByRole('textbox', { name: words.body })
const holding = (type: string, ...content: Doc[]): Doc => ({ type, content })

const thrownInPage: Error[] = []

test.beforeEach(({ page }) => {
  thrownInPage.length = 0
  page.on('pageerror', (error) => thrownInPage.push(error))
})

test.afterEach(() => {
  expect(thrownInPage).toEqual([])
})

async function open(page: Page, ...content: Doc[]): Promise<string> {
  await logIn(page)
  const id = await createPost(page, '화살표', content)
  await page.goto(`/admin/posts/${id}`)
  await expect(body(page)).toBeVisible()
  return id
}

async function openEmptyLine(page: Page): Promise<string> {
  const id = await open(page, paragraph(''))
  await body(page).click()
  await expect(body(page)).toBeFocused()
  return id
}

function linesIn({ type, content = [] }: Doc): string[] {
  const isLine = ['paragraph', 'heading', 'codeBlock'].includes(type)
  return isLine ? [content.map(({ text }) => text).join('')] : content.flatMap(linesIn)
}

async function expectSaved(page: Page, id: string, ...lines: string[]) {
  await expect.poll(async () => (await savedBlocks(page, id)).flatMap(linesIn)).toEqual(lines)
}

async function paste(page: Page, type: 'text/plain' | 'text/html', copied: string) {
  await body(page).evaluate(
    (element, { type, copied }) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData(type, copied)
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
    },
    { type, copied },
  )
}

async function compose(keyboard: CDPSession, ...steps: string[]) {
  for (const text of steps) {
    await keyboard.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
  }
  await keyboard.send('Input.insertText', { text: steps.at(-1)! })
}

test.describe('컴퓨터에서', () => {
  test.use({ viewport: { width: 1400, height: 900 }, isMobile: false, hasTouch: false })

  test('->를 치면 문단, 제목, 목록, 콜아웃, 표의 칸 어디서나 → 한 글자가 되어 저장된다', async ({ page }) => {
    const heading: Doc = { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '나' }] }
    const row = (type: string, text: string) => holding('tableRow', holding(type, paragraph(text)))
    const id = await open(
      page,
      paragraph('가'),
      heading,
      holding('bulletList', holding('listItem', paragraph('다'))),
      holding('callout', paragraph('라')),
      holding('table', row('tableHeader', '마'), row('tableCell', '바')),
      paragraph('사'),
    )
    for (const text of ['가', '나', '다', '라', '마', '바', '사']) {
      await body(page).getByText(text, { exact: true }).click()
      await page.keyboard.type('->')
      await expect(body(page)).toContainText('→')
    }
    await expect.poll(async () => (await savedBlocks(page, id)).flatMap(linesIn).join('').match(/→/g)?.length).toBe(7)
    expect((await savedBlocks(page, id)).flatMap(linesIn).join('')).not.toContain('->')
  })

  test('줄 맨 앞, 빈칸 뒤, 글자 바로 뒤에서 모두 바뀌고 이어 친 글자는 그 뒤에 써진다', async ({ page }) => {
    const id = await openEmptyLine(page)
    await page.keyboard.type('-> a -> b->c')
    await expectSaved(page, id, '→ a → b→c')
  })

  test('<-를 치면 ←가 되고, 이어서 >를 치면 ↔ 한 글자가 된다', async ({ page }) => {
    const id = await openEmptyLine(page)
    await page.keyboard.type('a <-')
    await expect(body(page)).toHaveText('a ←')
    await page.keyboard.type('>')
    await expect(body(page)).toHaveText('a ↔')
    await page.keyboard.type(' b')
    await page.keyboard.press('Enter')
    await page.keyboard.type('<- c<-d <-> e<->f->g')
    await expectSaved(page, id, 'a ↔ b', '← c←d ↔ e↔f→g')
  })

  test('굵은 글자 안에서 바뀐 화살표는 굵은 채로 남는다', async ({ page }) => {
    const id = await openEmptyLine(page)
    await page.keyboard.press('ControlOrMeta+b')
    await page.keyboard.type('a->b<-c<->d')
    await expectSaved(page, id, 'a→b←c↔d')
    await expect(body(page).locator('strong')).toHaveText('a→b←c↔d')
  })

  test('코드 블록과 인라인 코드 안에서는 바뀌지 않는다', async ({ page }) => {
    const typed = ['->', 'x<-1', 'ch <- v', 'x <- 1', 'a <-> b'].join(';')
    const inlineCode: Doc = { type: 'text', text: 'f()', marks: [{ type: 'code' }] }
    const codeBlock = holding('codeBlock', { type: 'text', text: 'fn f()' })
    const id = await open(page, holding('paragraph', inlineCode), codeBlock, holding('codeBlock', { type: 'text', text: '←' }), paragraph('끝'))
    await body(page).locator('p code').click()
    await page.keyboard.type(typed)
    await body(page).locator('pre code').first().click()
    await page.keyboard.type(typed)
    await expect.poll(async () => (await savedBlocks(page, id)).flatMap(linesIn).join('').split(typed).length).toBe(3)
    await expect(body(page).locator('p code')).toContainText(typed)
    await body(page).locator('pre code').nth(1).click()
    await page.keyboard.press('ControlOrMeta+ArrowRight')
    await page.keyboard.type('>')
    await expect(body(page).locator('pre code').nth(1)).toHaveText(/^(←>|>←)$/)
  })

  test('백틱으로 인라인 코드를 만드는 도중에도 바뀌지 않고, 코드를 닫은 뒤에는 바뀐다', async ({ page }) => {
    const id = await openEmptyLine(page)
    await page.keyboard.type('`a->b` c->d `ch <- v` e<-f `x<-1` g<->h `i <-> j`')
    await expect(body(page).locator('code')).toHaveText(['a->b', 'ch <- v', 'x<-1', 'i <-> j'])
    await expectSaved(page, id, 'a->b c→d ch <- v e←f x<-1 g↔h i <-> j')
  })

  test('더 긴 화살표와 <<-는 반쪽만 바뀌지 않고 친 그대로 남는다', async ({ page }) => {
    const id = await openEmptyLine(page)
    await page.keyboard.type('a --> b <-- c <--> d <<- e')
    await expectSaved(page, id, 'a --> b <-- c <--> d <<- e')
  })

  test('붙여 넣은 ->, <-, <->는 그대로 두고, 이어서 글을 써도 바뀌지 않는다', async ({ page }) => {
    const id = await openEmptyLine(page)
    await paste(page, 'text/plain', 'a <- b <-> c->')
    await page.keyboard.type(' d')
    await page.keyboard.press('Enter')
    await paste(page, 'text/html', '<p>e -&gt; f &lt;-&gt; <strong>g&lt;-</strong></p>')
    await page.keyboard.press('Enter')
    await page.keyboard.type('h')
    await expectSaved(page, id, 'a <- b <-> c-> d', 'e -> f <-> g<-', 'h')
  })

  for (const [typed, arrow] of [
    ['->', '→'],
    ['<-', '←'],
    ['<->', '↔'],
  ]) {
    for (const [name, key] of [
      ['실행 취소', 'ControlOrMeta+z'],
      ['Backspace', 'Backspace'],
    ]) {
      test(`${arrow}로 바뀐 직후 ${name} 한 번이면 ${typed}로 돌아오고, 이어 써도 다시 바뀌지 않는다`, async ({ page }) => {
        const id = await openEmptyLine(page)
        await page.keyboard.type(`a ${typed}`)
        await expect(body(page)).toHaveText(`a ${arrow}`)
        await page.keyboard.press(key)
        await expect(body(page)).toHaveText(`a ${typed}`)
        await page.keyboard.type(' b')
        await page.keyboard.press('Enter')
        await page.keyboard.type('c')
        await expectSaved(page, id, `a ${typed} b`, 'c')
      })
    }
  }

  test('코드 밖에서 비교로 쓴 x<-1은 바뀌지만, 바뀐 직후 Backspace로 되돌려 그대로 쓸 수 있다', async ({ page }) => {
    const id = await openEmptyLine(page)
    await page.keyboard.type('x<-1 y<-')
    await expect(body(page)).toHaveText('x←1 y←')
    await page.keyboard.press('Backspace')
    await expect(body(page)).toHaveText('x←1 y<-')
    await page.keyboard.type('1')
    await expectSaved(page, id, 'x←1 y<-1')
  })

  test('글을 이어 쓴 뒤의 Backspace는 화살표를 되돌리지 않고 한 글자를 지운다', async ({ page }) => {
    const id = await openEmptyLine(page)
    await page.keyboard.type('a->b')
    await page.keyboard.press('Backspace')
    await expect(body(page)).toHaveText('a→')
    await page.keyboard.press('Backspace')
    await expect(body(page)).toHaveText('a')
    await expectSaved(page, id, 'a')
  })

  test('한글을 조합하다 바로 화살표를 쳐도 앞뒤 글자가 깨지지 않는다', async ({ page }) => {
    const id = await openEmptyLine(page)
    const keyboard = await page.context().newCDPSession(page)
    await compose(keyboard, 'ㄱ', '가')
    await page.keyboard.type('->')
    await compose(keyboard, 'ㄴ', '나')
    await page.keyboard.type('<-')
    await compose(keyboard, 'ㄷ', '다')
    await page.keyboard.type('<->')
    await compose(keyboard, 'ㄹ', '라')
    await page.keyboard.type(' -> ')
    await compose(keyboard, 'ㅁ', '마', '말')
    await expect(body(page)).toHaveText('가→나←다↔라 → 말')
    await expectSaved(page, id, '가→나←다↔라 → 말')
  })

  for (const [typed, arrow] of [
    ['->', '→'],
    ['<-', '←'],
    ['<->', '↔'],
  ]) {
    test(`조합 중인 글자는 건드리지 않고, 조합으로 들어온 ${typed}는 조합이 끝날 때 ${arrow}로 바뀐다`, async ({ page }) => {
      const id = await openEmptyLine(page)
      const keyboard = await page.context().newCDPSession(page)
      const text = `가${typed}`
      await keyboard.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
      await expect(body(page)).toHaveText(text)
      await keyboard.send('Input.insertText', { text })
      await expect(body(page)).toHaveText(`가${arrow}`)
      await page.keyboard.press('Backspace')
      await expect(body(page)).toHaveText(text)
      await compose(keyboard, 'ㄴ', '나')
      await expectSaved(page, id, `${text}나`)
    })
  }

  test('← 뒤의 >가 조합으로 들어와도 ↔가 되고, Backspace는 <->로 되돌린다', async ({ page }) => {
    const id = await openEmptyLine(page)
    const keyboard = await page.context().newCDPSession(page)
    await page.keyboard.type('a <-')
    await expect(body(page)).toHaveText('a ←')
    await compose(keyboard, '>')
    await expect(body(page)).toHaveText('a ↔')
    await page.keyboard.press('Backspace')
    await expect(body(page)).toHaveText('a <->')
    await expectSaved(page, id, 'a <->')
  })

  test('제목 칸의 화살표는 친 그대로 남는다', async ({ page }) => {
    await openEmptyLine(page)
    const title = page.getByRole('textbox', { name: words.titleLabel, exact: true })
    await title.fill('')
    await title.click()
    await page.keyboard.type('a -> b <- c <-> d')
    await expect(title).toHaveValue('a -> b <- c <-> d')
  })

  test('발행한 글의 본문, 요약, RSS에는 화살표 글자가 그대로 나온다', async ({ page }) => {
    await logIn(page)
    const category = await createCategory(page, '화살표 카테고리')
    const id = await createPost(page, '화살표 발행', [paragraph('')], category)
    await page.goto(`/admin/posts/${id}`)
    await body(page).click()
    await page.keyboard.type('초안 -> 발행 <- 고침 <-> 독자')
    await expectSaved(page, id, '초안 → 발행 ← 고침 ↔ 독자')
    const { version } = (await (await page.request.get(`/api/posts/${id}`)).json()) as { version: number }
    const published = await page.request.post(`/api/posts/${id}/publish`, { headers: { 'X-Artisan': '1' }, data: { version } })
    expect(published.status(), await published.text()).toBe(200)
    const { number } = (await published.json()) as { number: number }
    await page.goto(`/posts/${number}`)
    await expect(page.locator('.post-body')).toHaveText('초안 → 발행 ← 고침 ↔ 독자')
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', '초안 → 발행 ← 고침 ↔ 독자')
    expect(await (await page.request.get('/rss.xml')).text()).toContain('초안 → 발행 ← 고침 ↔ 독자')
  })
})

test('휴대폰에서도 화살표로 바뀌고 Backspace로 되돌아온다', async ({ page }) => {
  const id = await openEmptyLine(page)
  await page.keyboard.type('a -> b <- c <->')
  await expect(body(page)).toHaveText('a → b ← c ↔')
  await page.keyboard.press('Backspace')
  await expect(body(page)).toHaveText('a → b ← c <->')
  await expectSaved(page, id, 'a → b ← c <->')
})
