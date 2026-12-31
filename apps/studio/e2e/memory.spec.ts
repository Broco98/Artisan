import { expect, test, type Page } from '@playwright/test'
import type { DrawerFile } from '../src/shared/api/types/DrawerFile.ts'
import { ko } from '../src/shared/i18n/ko.ts'
import { createCategory, logIn } from './studio.ts'

const headers = { 'X-Artisan': '1' }
const thisRun = `실행 ${Date.now()}`

const inApi = (path: string) => '/api/memory/' + path.split('/').map(encodeURIComponent).join('/')
const inStudio = (path: string) => '/admin/memory/' + path.split('/').map(encodeURIComponent).join('/')

async function put(page: Page, path: string, body: string, version?: number): Promise<DrawerFile> {
  const reply = await page.request.put(inApi(path), { headers, data: { body, version } })
  expect(reply.ok(), await reply.text()).toBe(true)
  return (await reply.json()) as DrawerFile
}

async function saved(page: Page, path: string): Promise<DrawerFile> {
  const reply = await page.request.get(inApi(path))
  expect(reply.status(), await reply.text()).toBe(200)
  return (await reply.json()) as DrawerFile
}

const editor = (page: Page) => page.getByRole('textbox', { name: ko.memory.body, exact: true })
const text = (page: Page) => page.locator('.memory-text')
const status = (page: Page) => page.getByRole('status')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const pathWindow = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true })
const pathField = (page: Page) => page.getByRole('textbox', { name: ko.memory.path.label, exact: true })
const conflictDialog = (page: Page) => page.getByRole('alertdialog', { name: ko.conflict.title })

async function changePath(page: Page, path: string) {
  await button(page, ko.memory.menu).click()
  await page.getByRole('menuitem', { name: ko.memory.path.change }).click()
  await pathField(page).fill(path)
  await pathWindow(page, ko.memory.path.change).getByRole('button', { name: ko.memory.path.change }).click()
}

test('주인은 사이드바에서 메모리로 가서 경로를 적어 만들고, 서식을 입혀 읽고, 글자 그대로 고친다', async ({ page }) => {
  await logIn(page)
  await page.goto('/admin/posts')
  await button(page, ko.admin.openSidebar).click()
  await page.getByRole('link', { name: ko.memory.title, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: ko.memory.title })).toBeVisible()

  await button(page, ko.memory.new).click()
  await pathField(page).fill(`${thisRun}/작업 기록/첫 기록.md`)
  await button(page, ko.memory.create).click()

  await expect(editor(page)).toBeFocused()
  await page.keyboard.type('# 오늘 정한 것\n\n**자동 저장**을 다시 쓴다\n')
  await expect(status(page)).toHaveText(ko.memory.save.saved)
  expect((await saved(page, `${thisRun}/작업 기록/첫 기록.md`)).body).toBe(
    '# 오늘 정한 것\n\n**자동 저장**을 다시 쓴다\n',
  )

  await button(page, ko.memory.read).click()
  await expect(text(page).getByRole('heading', { name: '오늘 정한 것' })).toBeVisible()
  await expect(text(page).locator('strong')).toHaveText('자동 저장')

  await page.getByRole('navigation', { name: ko.common.path }).getByRole('link', { name: ko.memory.title }).click()
  const folder = page.locator('details').filter({ has: page.locator('summary', { hasText: thisRun }) }).first()
  await expect(folder.locator('details > summary')).toContainText('작업 기록')
  await folder.getByRole('link', { name: '첫 기록.md' }).click()
  await expect(text(page).locator('strong')).toHaveText('자동 저장')

  await button(page, ko.memory.edit).click()
  await expect(editor(page)).toHaveValue('# 오늘 정한 것\n\n**자동 저장**을 다시 쓴다\n')
  await editor(page).fill('# 고친 제목\n')
  await expect(status(page)).toHaveText(ko.memory.save.saved)
  await page.reload()
  await expect(text(page).getByRole('heading', { name: '고친 제목' })).toBeVisible()
})

test('폴더를 접으면 안에 든 메모리가 숨는다', async ({ page }) => {
  await logIn(page)
  await put(page, `${thisRun} 접기/안에 든 것.md`, '본문')
  await page.goto('/admin/memory')
  const inside = page.getByRole('link', { name: '안에 든 것.md' })
  await expect(inside).toBeVisible()

  await page.locator('summary', { hasText: `${thisRun} 접기` }).click()

  await expect(inside).toBeHidden()
})

test('메모리에 적힌 HTML과 스크립트는 실행되지 않고 글자로 보이며, 위험한 주소는 링크가 되지 않는다', async ({ page }) => {
  const failures: string[] = []
  const outside: string[] = []
  page.on('dialog', (dialog) => {
    failures.push(`창이 떴다: ${dialog.message()}`)
    void dialog.dismiss()
  })
  page.on('request', (request) => {
    if (request.url().includes('outside.invalid')) outside.push(request.url())
  })
  await logIn(page)
  const path = `${thisRun}/위험한 것.md`
  await put(
    page,
    path,
    [
      '<script>window.broken = "script"</script>',
      '',
      '<img src="x" onerror="window.broken = \'onerror\'">',
      '',
      '글 속의 <b onclick="window.broken = 1">굵은 태그</b>와 <iframe src="javascript:window.parent.broken = 1"></iframe>',
      '',
      '<svg onload="window.broken = \'svg\'"></svg>',
      '',
      '<a href="javascript:window.broken = \'a\'">HTML 링크</a>',
      '',
      '[스크립트 링크](javascript:window.broken=1)',
      '',
      '[섞어 쓴 링크](JaVaScRiPt:window.broken=1)',
      '',
      '[엔티티 링크](java&#115;cript:window.broken=1)',
      '',
      '[줄바꿈 링크](<java&#10;script:window.broken=1>)',
      '',
      '[데이터 링크](data:text/html,<script>parent.broken=1</script>)',
      '',
      '<javascript:window.broken=1>',
      '',
      '![스크립트 그림](javascript:window.broken=1)',
      '',
      '![따옴표 그림](x"onerror="window.broken=1)',
      '',
      '![바깥 그림](https://outside.invalid/seen.png)',
      '',
      '[참조 링크][위험]',
      '',
      '[위험]: javascript:window.broken=1',
      '',
      '[괜찮은 링크](https://example.com/a)',
    ].join('\n'),
  )

  await page.goto(inStudio(path))

  await expect(text(page)).toContainText('<script>window.broken = "script"</script>')
  await expect(text(page)).toContainText('<img src="x" onerror="window.broken = \'onerror\'">')
  await expect(text(page)).toContainText('<b onclick="window.broken = 1">굵은 태그</b>')
  await expect(text(page)).toContainText('<a href="javascript:window.broken = \'a\'">HTML 링크</a>')
  await expect(text(page).locator('script, img, iframe, svg, b')).toHaveCount(0)
  for (const words of ['스크립트 링크', '섞어 쓴 링크', '엔티티 링크', '데이터 링크', '참조 링크']) {
    await expect(text(page)).toContainText(words)
    await expect(text(page).getByRole('link', { name: words })).toHaveCount(0)
  }
  const addresses = await text(page)
    .locator('a')
    .evaluateAll((links) => (links as HTMLAnchorElement[]).map((link) => link.protocol))
  expect(addresses.filter((protocol) => !['http:', 'https:'].includes(protocol))).toEqual([])
  const attributes = await text(page)
    .locator('*')
    .evaluateAll((all) => all.flatMap((element) => element.getAttributeNames()))
  expect(attributes.filter((name) => name.startsWith('on'))).toEqual([])
  const good = text(page).getByRole('link', { name: '괜찮은 링크' })
  await expect(good).toHaveAttribute('href', 'https://example.com/a')
  await expect(good).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(text(page).getByRole('link', { name: '바깥 그림' })).toBeVisible()

  expect(await page.evaluate(() => (window as unknown as { broken?: unknown }).broken)).toBeUndefined()
  expect(failures).toEqual([])
  expect(outside).toEqual([])
})

test('표, 할 일 목록, 코드가 서식을 입고 보인다', async ({ page }) => {
  await logIn(page)
  const path = `${thisRun}/서식.md`
  await put(
    page,
    path,
    '| 이름 | 값 |\n| --- | --- |\n| 가 | 1 |\n\n- [x] 끝낸 일\n- [ ] 남은 일\n\n~~지운 말~~\n\n```rust\nfn main() {}\n```\n',
  )

  await page.goto(inStudio(path))

  await expect(text(page).getByRole('cell', { name: '가' })).toBeVisible()
  await expect(text(page).getByRole('checkbox')).toHaveCount(2)
  await expect(text(page).getByRole('checkbox').first()).toBeChecked()
  await expect(text(page).locator('del')).toHaveText('지운 말')
  await expect(text(page).locator('pre code')).toHaveText('fn main() {}\n')
})

test('규칙을 어긴 경로는 까닭을 알리고 만들지 않으며, 이미 있는 경로도 알린다', async ({ page }) => {
  await logIn(page)
  const taken = `${thisRun}/이미 있음.md`
  await put(page, taken, '먼저 적은 것')
  await page.goto('/admin/memory')
  await button(page, ko.memory.new).click()
  const alert = pathWindow(page, ko.memory.new).getByRole('alert')
  const { problems } = ko.memory.path

  for (const [path, why] of [
    ['', problems.empty],
    ['/앞', problems.edge],
    ['뒤/', problems.edge],
    ['가//나', problems.emptyPart],
    ['가/../나', problems.dots],
    ['.', problems.dots],
    [' 앞', problems.spaces],
    ['뒤 ', problems.spaces],
    ['가 /나', problems.spaces],
    ['가/\u3000나', problems.spaces],
    [' ', problems.spaces],
    ['가\t나', problems.control],
    ['가'.repeat(256), problems.tooLong],
    [taken, ko.memory.path.taken],
  ]) {
    await pathField(page).fill(path)
    await button(page, ko.memory.create).click()
    await expect(alert).toHaveText(why)
  }

  expect((await saved(page, taken)).body).toBe('먼저 적은 것')
  const longest = `${thisRun}/${'가'.repeat(255 - thisRun.length - 1)}`
  await pathField(page).fill(longest)
  await button(page, ko.memory.create).click()
  await expect(editor(page)).toBeFocused()
  await page.reload()
  await expect(editor(page)).toBeVisible()
  expect((await saved(page, longest)).body).toBe('')
  await page.goto('/admin/memory')
  await expect(page.getByTitle(longest)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
})

test('고치던 것을 저장한 뒤 경로를 바꾸고, 이미 있는 경로로는 바꾸지 않는다', async ({ page }) => {
  await logIn(page)
  const [before, after, taken] = [`${thisRun}/옛 자리.md`, `${thisRun}/새 자리/100% #1?.md`, `${thisRun}/찬 자리.md`]
  await put(page, before, '처음')
  await put(page, taken, '다른 것')
  await page.goto(inStudio(before))
  await button(page, ko.memory.edit).click()
  await editor(page).fill('고친 뒤 바로 옮긴다')

  await changePath(page, taken)
  await expect(pathWindow(page, ko.memory.path.change).getByRole('alert')).toHaveText(ko.memory.path.taken)
  await pathField(page).fill(after)
  await pathField(page).press('Enter')

  await expect(page).toHaveURL(new RegExp(encodeURIComponent('100% #1?.md').replace('?', '\\?') + '$'))
  await expect(text(page)).toHaveText('고친 뒤 바로 옮긴다')
  expect((await saved(page, after)).body).toBe('고친 뒤 바로 옮긴다')
  expect((await page.request.get(inApi(before))).status()).toBe(404)
  expect((await saved(page, taken)).body).toBe('다른 것')
  await page.reload()
  await expect(text(page)).toHaveText('고친 뒤 바로 옮긴다')
})

test('경로를 바꾸는 창도 규칙을 어긴 까닭을 알리고, 고치지 않은 경로는 그대로 둔다', async ({ page }) => {
  await logIn(page)
  const path = `${thisRun}/그대로 둘 각.md`
  const first = await put(page, path, '본문')
  await page.goto(inStudio(path))

  await changePath(page, '가/../나')
  const window = pathWindow(page, ko.memory.path.change)
  await expect(window.getByRole('alert')).toHaveText(ko.memory.path.problems.dots)
  await pathField(page).fill('\t가')
  await pathField(page).press('Enter')
  await expect(window.getByRole('alert')).toHaveText(ko.memory.path.problems.control)
  for (const same of [path, path.normalize('NFD')]) {
    await pathField(page).fill(same)
    await pathField(page).press('Enter')
    await expect(window).toBeHidden()
    expect(await saved(page, path)).toEqual(first)
    await button(page, ko.memory.menu).click()
    await page.getByRole('menuitem', { name: ko.memory.path.change }).click()
  }
})

test('풀어 쓴 한글로 적은 경로도 합친 한글의 메모리로 만들어지고 열린다', async ({ page }) => {
  await logIn(page)
  const path = `${thisRun}/작업 각.md`
  const apart = path.normalize('NFD')
  await page.goto('/admin/memory')
  await button(page, ko.memory.new).click()
  await pathField(page).fill(apart)
  await button(page, ko.memory.create).click()
  await expect(editor(page)).toBeFocused()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(path)
  expect((await saved(page, apart)).path).toBe(path)

  await page.goto(inStudio(apart))
  await editor(page).fill('풀어 쓴 주소로 열어 고침')
  await expect(status(page)).toHaveText(ko.memory.save.saved)
  expect((await saved(page, path)).body).toBe('풀어 쓴 주소로 열어 고침')
})

test('너무 길거나 너무 깊이 겹친 메모리는 글자 그대로 보이고, 고치면 다시 서식을 입는다', async ({ page }) => {
  await logIn(page)
  const longest = '# 제목\n\n' + '가나다 '.repeat(20_000)
  for (const [name, body] of [
    ['길이', longest.slice(0, 50_001)],
    ['한 줄로 가득', 'abc 가나 '.repeat(80_000)],
    ['목록', '- '.repeat(1000) + '끝'],
    ['아주 깊은 목록', '- '.repeat(20_000) + '끝'],
    ['인용', '>'.repeat(5000) + '끝'],
    ['번호', '1. '.repeat(900) + '끝'],
    ['기울임', '*a '.repeat(1700) + '끝' + '*'.repeat(1700)],
    ['계단', Array.from({ length: 120 }, (_, depth) => '  '.repeat(depth) + '- 끝').join('\n')],
  ]) {
    const path = `${thisRun}/그대로 보일 것/${name}.md`
    await put(page, path, body)
    await page.goto(inStudio(path))
    await expect(page.getByText(ko.memory.plain), name).toBeVisible()
    await expect(editor(page), name).toHaveValue(body)
    await expect(editor(page), name).not.toBeEditable()
    await expect(text(page)).toHaveCount(0)

    await button(page, ko.memory.edit).click()
    await expect(editor(page)).toBeEditable()
    await expect(editor(page)).toHaveValue(body)
    await editor(page).fill('- '.repeat(20) + '끝')
    await button(page, ko.memory.read).click()
    await expect(text(page).locator('li').last()).toHaveText('끝')
    await expect(page.getByText(ko.memory.plain)).toHaveCount(0)
    await expect(status(page)).toHaveText(ko.memory.save.saved)
  }

  const path = `${thisRun}/서식을 입을 만큼 긴 것.md`
  await put(page, path, longest.slice(0, 50_000))
  await page.goto(inStudio(path))
  await expect(text(page).getByRole('heading', { name: '제목' })).toBeVisible()
})

test('이름이 posts인 메모리를 열어도 글 목록에 있는 것처럼 카테고리를 펴지 않는다', async ({ page }) => {
  await logIn(page)
  const [outer, inner] = [`${thisRun} 바깥`, `${thisRun} 안쪽`]
  const category = await createCategory(page, inner, await createCategory(page, outer))
  const path = `${thisRun}/posts`
  await put(page, path, '본문')
  const sidebar = page.getByRole('complementary')
  await page.setViewportSize({ width: 1280, height: 900 })

  await page.goto(`/admin/posts?category=${category}`)
  await expect(sidebar.getByRole('link', { name: inner })).toBeVisible()
  await page.goto(`${inStudio(path)}?category=${category}`)

  await expect(text(page)).toHaveText('본문')
  await expect(sidebar.getByRole('link', { name: outer })).toBeVisible()
  await expect(sidebar.getByRole('link', { name: inner })).toBeHidden()
})

test('다른 기기가 먼저 고친 메모리의 경로를 바꾸려 하면 바꾸지 않고 충돌을 알린다', async ({ page }) => {
  await logIn(page)
  const path = `${thisRun}/옮기다 충돌.md`
  const first = await put(page, path, '처음')
  await page.goto(inStudio(path))
  await expect(text(page)).toHaveText('처음')
  await put(page, path, '에이전트가 고침', first.version)

  await changePath(page, `${thisRun}/옮기지 못한 자리.md`)

  await conflictDialog(page).getByRole('button', { name: ko.conflict.load }).click()
  await expect(text(page)).toHaveText('에이전트가 고침')
  expect((await saved(page, path)).body).toBe('에이전트가 고침')
})

test('고치는 동안 다른 기기가 경로를 바꿨으면 까닭을 알리고, 알린 뒤에는 떠날 수 있다', async ({ page }) => {
  await logIn(page)
  const [path, moved] = [`${thisRun}/옮겨질 것.md`, `${thisRun}/옮겨진 것.md`]
  const first = await put(page, path, '처음')
  await page.goto(inStudio(path))
  await button(page, ko.memory.edit).click()
  const move = await page.request.post(inApi(path) + '/move', { headers, data: { path: moved, version: first.version } })
  expect(move.ok(), await move.text()).toBe(true)

  await editor(page).fill('갈 곳을 잃은 글')

  await expect(page.getByRole('alert')).toHaveText(ko.memory.lostPlace)
  await expect(editor(page)).toHaveValue('갈 곳을 잃은 글')
  await page.getByRole('navigation', { name: ko.common.path }).getByRole('link', { name: ko.memory.title }).click()
  await expect(page).toHaveURL(/\/admin\/memory$/)
  expect((await saved(page, moved)).body).toBe('처음')
})

test('다른 기기가 먼저 고쳤으면 저장하지 않고 알리며, 불러오거나 덮어쓸 수 있다', async ({ page }) => {
  await logIn(page)
  const path = `${thisRun}/함께 고침.md`
  const first = await put(page, path, '처음')
  await page.goto(inStudio(path))
  await button(page, ko.memory.edit).click()
  const agent = await put(page, path, '에이전트가 고침', first.version)

  await editor(page).fill('주인이 고침')
  await expect(conflictDialog(page)).toContainText(ko.conflict.description)
  expect((await saved(page, path)).body).toBe('에이전트가 고침')
  await conflictDialog(page).getByRole('button', { name: ko.conflict.load }).click()
  await expect(editor(page)).toHaveValue('에이전트가 고침')

  await put(page, path, '에이전트가 또 고침', agent.version)
  await editor(page).fill('주인이 다시 고침')
  await conflictDialog(page).getByRole('button', { name: ko.conflict.overwrite }).click()
  await expect(conflictDialog(page)).toBeHidden()
  await expect(status(page)).toHaveText(ko.memory.save.saved)
  expect((await saved(page, path)).body).toBe('주인이 다시 고침')
})

test('열어 보기만 하면 저장하지 않고, 한 곳을 고쳐도 나머지 줄 끝과 빈 줄은 그대로다', async ({ page }) => {
  await logIn(page)
  const path = `${thisRun}/줄 끝.md`
  const first = await put(page, path, '\r\n첫 줄\r\n둘째 줄\n셋째 줄\r넷째 줄\r\n\r\n\r\n')
  await page.goto(inStudio(path))
  await button(page, ko.memory.edit).click()
  await expect(editor(page)).toHaveValue('\n첫 줄\n둘째 줄\n셋째 줄\n넷째 줄\n\n\n')
  await button(page, ko.memory.read).click()
  expect((await saved(page, path)).version).toBe(first.version)

  await button(page, ko.memory.edit).click()
  await editor(page).evaluate((box: HTMLTextAreaElement) => {
    const at = box.value.indexOf('둘째 줄') + '둘째 줄'.length
    box.focus()
    box.setSelectionRange(at, at)
  })
  await page.keyboard.type(' 더함\n끼운 줄')
  await expect(status(page)).toHaveText(ko.memory.save.saved)

  expect((await saved(page, path)).body).toBe(
    '\r\n첫 줄\r\n둘째 줄 더함\r\n끼운 줄\n셋째 줄\r넷째 줄\r\n\r\n\r\n',
  )
})

test('줄 끝이 섞인 본문에서 줄을 더하거나 지워도 줄 수가 줄지 않는다', async ({ page }) => {
  await logIn(page)
  for (const [name, kept, typed, expected] of [
    ['글자 지우기', 'a\rX\nb', 'a\n\nb', 'a\n\nb'],
    ['줄 더하기', 'a\rb\nc', 'a\nb\n\nc', 'a\rb\n\nc'],
    ['줄 둘 더하기', 'a\rb\nc', 'a\nb\n\n\nc', 'a\rb\n\n\nc'],
    ['CRLF 줄 지우기', 'a\r\nb\r\nc', 'a\nc', 'a\r\nc'],
  ]) {
    const path = `${thisRun}/섞인 줄 끝/${name}.md`
    await put(page, path, kept)
    await page.goto(inStudio(path))
    await button(page, ko.memory.edit).click()
    await editor(page).fill(typed)
    await expect(status(page)).toHaveText(ko.memory.save.saved)
    expect((await saved(page, path)).body, name).toBe(expected)
  }
})

test('고친 뒤 바로 목록으로 가도 저장되고, 없는 메모리는 없다고 알린다', async ({ page }) => {
  await logIn(page)
  const path = `${thisRun}/떠나기.md`
  await put(page, path, '처음')
  await page.goto(inStudio(path))
  await button(page, ko.memory.edit).click()
  await editor(page).fill('떠나기 전에 고침')
  await page.getByRole('navigation', { name: ko.common.path }).getByRole('link', { name: ko.memory.title }).click()
  await expect(page).toHaveURL(/\/admin\/memory$/)
  expect((await saved(page, path)).body).toBe('떠나기 전에 고침')

  await page.goto(inStudio(`${thisRun}/없는 것.md`))
  await expect(page.getByRole('alert')).toHaveText(ko.memory.notFound)
})
