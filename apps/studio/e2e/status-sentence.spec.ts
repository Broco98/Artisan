import { expect, test, type Locator, type Page, type Route } from '@playwright/test'
import { ko } from '../src/shared/i18n/ko.ts'
import { textContrast } from './contrast.ts'
import {
  backToList,
  backToWorkroom,
  createCategory,
  createPost,
  editPost,
  logIn,
  makePrivate,
  openPublishWindow,
  paragraph,
  pick,
  pickFromPostMenu,
  publishAsSaved,
  publishPost,
  readerPage,
  statusSentence,
  statusWindow,
  writeButton,
} from './studio.ts'

const headers = { 'X-Artisan': '1' }
const BLANK = '나만 보기'
const PRIVATE = '나만 보기 · 저장됨'
const PUBLIC = '공개 · 독자가 보는 글과 같아요'
const CHANGED = '공개 · 고친 내용은 아직 독자에게 안 보여요'
const FAILED = '저장하지 못했어요. 곧 다시 시도해요'
const OFFLINE = '인터넷이 끊겼어요. 연결되면 저장해요'
const CONFLICT = '다른 기기에서 고쳐 저장을 멈췄어요'
const SAVING = '저장하는 중…'
const AFTER_WRITING = ['독자 화면', '발행', '더 보기']
const LONGER_THAN_AUTOSAVE_DELAY = 1500
const PAST_FIRST_RETRY = 2500
const PAST_DOUBLE_PRESS = 600
const OUTSIDE_THE_WINDOW = { x: 5, y: 700 }
const STATES = ['blank', 'private', 'public', 'changed'] as const

const titleBox = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.titleLabel, exact: true })
const bodyBox = (page: Page) => page.getByRole('textbox', { name: ko.postEdit.body })
const box = async (element: Locator) => (await element.boundingBox())!
const inBar = (page: Page, name: string) => page.getByRole('banner').getByRole('button', { name, exact: true })

async function expectOnTheRight(page: Page, names: string[]) {
  const buttons = page.locator('.bar-end').getByRole('button')
  await expect(buttons).toHaveCount(names.length)
  for (const [n, name] of names.entries()) await expect(buttons.nth(n)).toHaveAccessibleName(name)
}

async function startPost(page: Page) {
  await page.goto('/admin/posts')
  await writeButton(page).click()
  await expect(titleBox(page)).toBeFocused()
}

async function postsInEveryState(page: Page, name: string) {
  const category = await createCategory(page, name)
  const write = (state: string) => createPost(page, `${name} ${state}`, [paragraph('본문')], category)
  const blank = (await (await page.request.post('/api/posts', { headers })).json()) as { id: string }
  const posts = { blank: blank.id, private: await write('비공개'), public: await write('공개'), changed: await write('고침') }
  await publishAsSaved(page, posts.public)
  await publishAsSaved(page, posts.changed)
  await editPost(page, posts.changed, { title: `${name} 다시 고침` })
  return posts
}

const SAVE_URL = '**/api/posts/*'
const UNPUBLISH_URL = '**/api/posts/*/unpublish'
const unpublishButton = (page: Page) => statusWindow(page).getByRole('button', { name: '비공개로 바꾸기', exact: true })
const conflictDialog = (page: Page) => page.getByRole('alertdialog', { name: ko.conflict.title })
const serverPost = async (page: Page, id: string) =>
  (await (await page.request.get(`/api/posts/${id}`)).json()) as { state: string; title: string; category_id: string }

function gate() {
  let open!: () => void
  const opened = new Promise<void>((resolve) => (open = resolve))
  return { open, opened }
}

async function answerSaves(page: Page, answer: (turn: number, route: Route) => Promise<void>): Promise<() => number> {
  let turn = 0
  await page.route(SAVE_URL, (route) => (route.request().method() === 'PUT' ? answer((turn += 1), route) : route.continue()))
  return () => turn
}

async function unpublishOnAnotherDevice(page: Page, id: string) {
  expect((await page.request.post(`/api/posts/${id}/unpublish`, { headers })).status()).toBe(200)
}

const failSaves = (page: Page) => answerSaves(page, (_, route) => route.abort())

async function rememberWhatIsSpoken(page: Page): Promise<() => Promise<string[]>> {
  const region = page.getByRole('banner').getByRole('status')
  await region.evaluate((element) => {
    const heard: string[] = []
    Object.assign(window, { heard })
    new MutationObserver(() => {
      const words = element.textContent
      if (words) heard.push(words)
    }).observe(element, { subtree: true, childList: true, characterData: true })
  })
  return () => page.evaluate(() => (window as unknown as { heard: string[] }).heard)
}

test('위쪽 막대의 문장과 오른쪽 단추가 새 글, 나만 보기, 공개, 고친 내용 있음을 따라 바뀐다', async ({ page }) => {
  await logIn(page)
  const category = `문장 ${Date.now()}`
  await createCategory(page, category)
  await startPost(page)
  await expect(statusSentence(page)).toHaveText(BLANK)
  await expectOnTheRight(page, ['더 보기'])

  await titleBox(page).fill('문장이 바뀌는 글')
  await expectOnTheRight(page, AFTER_WRITING)
  await expect(statusSentence(page)).toHaveText(`나만 보기 · ${SAVING}`)
  await expect(statusSentence(page)).toHaveText(PRIVATE)
  await bodyBox(page).fill('본문')
  await pick(page.getByRole('combobox', { name: ko.postEdit.category.label }), category)
  await expect(statusSentence(page)).toHaveText(PRIVATE)

  await publishPost(page)
  await expect(statusSentence(page)).toHaveText(PUBLIC)
  await expectOnTheRight(page, ['독자 화면', '링크 복사', '더 보기'])

  await titleBox(page).fill('고친 제목')
  await expectOnTheRight(page, ['독자 화면', '다시 발행', '더 보기'])
  await expect(statusSentence(page)).toHaveText(CHANGED)
  await page.reload()
  await expect(statusSentence(page)).toHaveText(CHANGED)

  await publishPost(page, '다시 발행')
  await expect(statusSentence(page)).toHaveText(PUBLIC)
  await expect(page.locator('.sheet-facts')).not.toContainText(/공개|나만 보기/)
})

test('본문만 적거나 표지만 골라도 독자 화면과 발행이 나타나고, 모두 지우면 다시 사라진다', async ({ page }) => {
  await logIn(page)
  await startPost(page)
  await bodyBox(page).click()
  await page.keyboard.type('가')
  await expectOnTheRight(page, AFTER_WRITING)
  await page.keyboard.press('Backspace')
  await expect(bodyBox(page)).toHaveText('')
  await expectOnTheRight(page, ['더 보기'])
  await expect(statusSentence(page)).toHaveText(BLANK)

  await pickFromPostMenu(page, ko.postEdit.cover.add)
  await page.getByRole('button', { name: '바다', exact: true }).click()
  await expectOnTheRight(page, AFTER_WRITING)
  await expect(statusSentence(page)).toHaveText(PRIVATE)
})

test('저장하지 못한 까닭, 끊긴 인터넷, 버전 충돌을 문장의 자리에서 알린다', async ({ page, context }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '저장이 막힌 글')
  await page.goto(`/admin/posts/${posts.public}`)
  await expect(statusSentence(page)).toHaveText(PUBLIC)

  await failSaves(page)
  await titleBox(page).fill('저장하지 못한 제목')
  await expect(statusSentence(page)).toHaveText(`공개 · ${FAILED}`)
  await expectOnTheRight(page, ['독자 화면', '다시 발행', '더 보기'])
  await backToList(page).click()
  await expect(page.getByText(ko.postEdit.save.stay, { exact: true })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${posts.public}$`))

  await context.setOffline(true)
  await expect(statusSentence(page)).toHaveText(`공개 · ${OFFLINE}`)
  await page.unroute(SAVE_URL)
  await context.setOffline(false)
  await expect(statusSentence(page)).toHaveText(CHANGED)

  await editPost(page, posts.public, { title: '다른 기기에서 고친 제목' })
  await titleBox(page).fill('이 기기에서 고친 제목')
  await expect(conflictDialog(page)).toBeVisible()
  await expect(page.locator('.sentence')).toHaveText(`공개 · ${CONFLICT}`)
  await conflictDialog(page).getByRole('button', { name: ko.conflict.load }).click()
  await expect(statusSentence(page)).toHaveText(CHANGED)
})

test('문장을 누르면 공개 글은 뜻과 주소와 링크 복사와 비공개로 바꾸기가, 나만 보기 글은 뜻만 나온다', async ({ page, context }) => {
  await logIn(page)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const posts = await postsInEveryState(page, '문장을 누를 글')
  for (const [state, meaning] of [
    ['blank', '나만 볼 수 있어요. 발행하면 독자도 볼 수 있어요.'],
    ['private', '나만 볼 수 있어요. 발행하면 독자도 볼 수 있어요.'],
  ] as const) {
    await page.goto(`/admin/posts/${posts[state]}`)
    await statusSentence(page).click()
    await expect(statusWindow(page)).toHaveText(meaning)
    await expect(statusWindow(page).locator('a, button')).toHaveCount(0)
  }
  for (const [state, meaning] of [
    ['changed', '독자는 마지막으로 발행한 글을 봐요. 다시 발행하면 고친 내용도 보여요.'],
    ['public', '누구나 이 주소에서 글을 볼 수 있어요.'],
  ] as const) {
    await page.goto(`/admin/posts/${posts[state]}`)
    const { number } = (await (await page.request.get(`/api/posts/${posts[state]}`)).json()) as { number: number }
    await statusSentence(page).click()
    await expect(statusWindow(page)).toContainText(meaning)
    const address = statusWindow(page).getByRole('link')
    await expect(address).toHaveAttribute('href', new RegExp(`/posts/${number}$`))
    await statusWindow(page).getByRole('button', { name: '링크 복사', exact: true }).click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(await address.getAttribute('href'))
  }

  await statusWindow(page).getByRole('button', { name: '비공개로 바꾸기', exact: true }).click()
  await expect(statusWindow(page)).toContainText('비공개로 바꿨어요')
  await expect(statusWindow(page)).toBeFocused()
  await expect(statusWindow(page).locator('a, button')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(statusSentence(page)).toBeFocused()
  await expect(statusSentence(page)).toHaveText(PRIVATE)
  await expectOnTheRight(page, AFTER_WRITING)
})

test('비공개로 바꾸지 못하면 까닭을 그 자리에서 알리고 공개로 남는다', async ({ page }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '숨기지 못할 글')
  await page.goto(`/admin/posts/${posts.public}`)
  await page.route(UNPUBLISH_URL, (route) => route.abort())
  await statusSentence(page).click()
  await statusWindow(page).getByRole('button', { name: '비공개로 바꾸기', exact: true }).click()
  const alert = statusWindow(page).getByRole('alert')
  await expect(alert).toHaveText(ko.common.networkError)
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    expect(await textContrast(alert), colorScheme).toBeGreaterThanOrEqual(4.5)
  }
  await page.unroute(UNPUBLISH_URL)
  await page.keyboard.press('Escape')
  await expect(statusSentence(page)).toHaveText(PUBLIC)
  await makePrivate(page)
  await expect(statusSentence(page)).toHaveText(PRIVATE)
})

test('비공개로 바꾸는 동안에는 창이 닫히지 않고 뒤의 화면을 누를 수 없어 결과를 놓치지 않는다', async ({ page }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '천천히 숨길 글')
  await page.goto(`/admin/posts/${posts.changed}`)
  const answer = gate()
  await page.route(UNPUBLISH_URL, async (route) => {
    await answer.opened
    await route.continue()
  })
  const publishButton = await box(inBar(page, '다시 발행'))
  await statusSentence(page).click()
  const unpublish = statusWindow(page).getByRole('button', { name: '비공개로 바꾸기', exact: true })
  await unpublish.click()
  await expect(unpublish).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.mouse.click(publishButton.x + publishButton.width / 2, publishButton.y + publishButton.height / 2)
  await expect(statusWindow(page)).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  answer.open()
  await expect(statusWindow(page)).toContainText('비공개로 바꿨어요')
  await expect(page.locator('.sentence')).toHaveText(PRIVATE)
})

test('키보드로 문장을 열고 Esc로 닫으면 초점이 문장으로 돌아온다', async ({ page }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '키보드로 열 글')
  for (const state of ['private', 'public'] as const) {
    await page.goto(`/admin/posts/${posts[state]}`)
    await backToList(page).focus()
    await page.keyboard.press('Tab')
    await expect(statusSentence(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(statusWindow(page)).toBeFocused()
    if (state === 'public') {
      await page.keyboard.press('Tab')
      await expect(statusWindow(page).getByRole('link')).toBeFocused()
    }
    await page.keyboard.press('Escape')
    await expect(statusWindow(page)).toHaveCount(0)
    await expect(statusSentence(page)).toBeFocused()
  }
})

test('글 목록은 그 글의 카테고리 목록으로, 미분류면 미분류 목록으로 간다', async ({ page }) => {
  await logIn(page)
  const parent = await createCategory(page, '돌아갈 자리 위')
  const child = await createCategory(page, '돌아갈 자리', parent)
  for (const [category, list] of [
    [child, child],
    [undefined, 'none'],
  ]) {
    await page.goto(`/admin/posts/${await createPost(page, '돌아갈 글', [paragraph('본문')], category)}`)
    await expect(titleBox(page)).toHaveValue('돌아갈 글')
    await backToList(page).click()
    await expect(page).toHaveURL(new RegExp(`/admin/posts\\?category=${list}$`))
  }
})

test('저장 실패와 공개 상태가 바뀐 것만 읽어 주고, 저장하는 중과 저장됨은 읽지 않으며, 다시 시도할 때마다 되풀이하지 않는다', async ({
  page,
}) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '읽어 줄 글')
  await page.goto(`/admin/posts/${posts.private}`)
  await expect(statusSentence(page)).toHaveText(PRIVATE)
  let heard = await rememberWhatIsSpoken(page)
  for (const word of ['하나', '하나 둘']) {
    await titleBox(page).fill(word)
    await expect(statusSentence(page)).toHaveText(`나만 보기 · ${SAVING}`)
    await expect(statusSentence(page)).toHaveText(PRIVATE)
  }
  expect(await heard()).toEqual([])

  const tries = await failSaves(page)
  await titleBox(page).fill('하나 둘 셋')
  await expect.poll(tries, { timeout: 10_000 }).toBeGreaterThanOrEqual(2)
  await expect(statusSentence(page)).toHaveText(`나만 보기 · ${FAILED}`)
  expect(await heard()).toEqual([FAILED])
  await page.unroute(SAVE_URL)
  await titleBox(page).fill('하나 둘 셋 넷')
  await expect(statusSentence(page)).toHaveText(PRIVATE)
  expect(await heard()).toEqual([FAILED])
  await failSaves(page)
  await titleBox(page).fill('다섯')
  await expect.poll(heard).toEqual([FAILED, FAILED])

  await page.unroute(SAVE_URL)
  await page.goto(`/admin/posts/${posts.public}`)
  await expect(statusSentence(page)).toHaveText(PUBLIC)
  heard = await rememberWhatIsSpoken(page)
  await titleBox(page).fill('고친 제목')
  await expect(statusSentence(page)).toHaveText(CHANGED)
  await makePrivate(page)
  expect(await heard()).toEqual([CHANGED, BLANK])
})

test('막대의 단추는 320px부터 겹치지 않고, 좁은 화면의 문장은 한 줄을 지켜 본문이 밀리지 않는다', async ({ page }) => {
  test.slow()
  await logIn(page)
  const posts = await postsInEveryState(page, '너비마다 볼 글')
  const top = page.locator('.sheet-head')
  for (const width of [320, 390, 721, 768, 960, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    const heights = new Set<number>()
    const tops = new Set<number>()
    const expectTidy = async (where: string) => {
      const parts = await Promise.all((await page.locator('.bar :is(a, button)').all()).map(box))
      for (const [n, part] of parts.entries()) {
        expect(part.x, where).toBeGreaterThanOrEqual(0)
        expect(part.x + part.width, where).toBeLessThanOrEqual(width)
        for (const other of parts.slice(n + 1)) {
          const apart =
            part.x + part.width <= other.x + 0.5 ||
            other.x + other.width <= part.x + 0.5 ||
            part.y + part.height <= other.y + 0.5 ||
            other.y + other.height <= part.y + 0.5
          expect(apart, where).toBe(true)
        }
      }
      const words = page.locator('.sentence .name')
      expect(await words.evaluate((element) => element.scrollWidth - element.clientWidth), where).toBeLessThanOrEqual(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth), where).toBeLessThanOrEqual(width)
      heights.add((await box(page.getByRole('banner'))).height)
      tops.add((await box(top)).y)
    }
    for (const state of STATES) {
      await page.goto(`/admin/posts/${posts[state]}`)
      await expect(statusSentence(page)).toBeVisible()
      await expectTidy(`${width}px ${state}`)
    }
    await failSaves(page)
    await titleBox(page).fill(`저장하지 못한 ${width}`)
    await expect(statusSentence(page)).toHaveText(`공개 · ${FAILED}`)
    await expectTidy(`${width}px 저장 실패`)
    await page.context().setOffline(true)
    await expect(statusSentence(page)).toHaveText(`공개 · ${OFFLINE}`)
    await expectTidy(`${width}px 끊김`)
    await page.unroute(SAVE_URL)
    await page.context().setOffline(false)
    await expect(statusSentence(page)).toHaveText(CHANGED)
    expect([...heights], `${width}px 막대`).toHaveLength(1)
    expect([...tops], `${width}px 본문`).toHaveLength(1)
    const sentence = await box(statusSentence(page))
    const publishButton = await box(inBar(page, '다시 발행'))
    if (width < 760) expect(sentence.y, `${width}px`).toBeGreaterThanOrEqual(publishButton.y + publishButton.height)
    if (width === 1440) {
      const bar = await box(page.getByRole('banner'))
      expect(Math.abs(sentence.x + sentence.width / 2 - (bar.x + bar.width / 2))).toBeLessThanOrEqual(8)
    }
  }
})

test('문장과 그 창의 글자는 밝은 바탕과 어두운 바탕에서 대비가 4.5:1을 넘는다', async ({ page }) => {
  test.slow()
  await logIn(page)
  const posts = await postsInEveryState(page, '대비를 잴 글')
  const expectLegible = async (words: Locator, where: string) => {
    await expect(words.first(), where).toBeVisible()
    for (const each of await words.all()) expect(await textContrast(each), where).toBeGreaterThanOrEqual(4.5)
  }
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const state of STATES) {
      await page.goto(`/admin/posts/${posts[state]}`)
      await statusSentence(page).hover()
      await expectLegible(page.locator('.sentence :is(b, .name > span)'), `${colorScheme} ${state}`)
      await statusSentence(page).click()
      await expectLegible(statusWindow(page).locator('p, a, button'), `${colorScheme} ${state} 창`)
    }
    await page.keyboard.press('Escape')
    await expectLegible(page.locator('.bar :is(a, button) .name, .bar-end button:not([aria-label])'), `${colorScheme} 막대`)
    await failSaves(page)
    await titleBox(page).fill(`저장하지 못한 ${colorScheme}`)
    await expect(statusSentence(page)).toHaveText(`공개 · ${FAILED}`)
    await expectLegible(page.locator('.sentence :is(b, .name > span)'), `${colorScheme} 저장 실패`)
    await page.unroute(SAVE_URL)
    await expect(statusSentence(page)).toHaveText(CHANGED, { timeout: 15_000 })
  }
})

test('고치다가 발행한 글과 같아지면 발행 창은 더 할 일이 없다고 말한다', async ({ page }) => {
  await logIn(page)
  const home = `처음 자리 ${Date.now()}`
  const away = `옮긴 자리 ${Date.now()}`
  const id = await createPost(page, '자리를 옮길 글', [paragraph('본문')], await createCategory(page, home))
  await createCategory(page, away)
  await publishAsSaved(page, id)
  await page.goto(`/admin/posts/${id}`)
  await pick(page.getByRole('combobox', { name: ko.postEdit.category.label }), away)
  await expect(statusSentence(page)).toHaveText(CHANGED)
  const window = await openPublishWindow(page, '다시 발행')
  await pick(window.getByRole('combobox', { name: ko.postEdit.category.label }), home)
  await expect(window).toContainText(ko.postEdit.publish.settled)
  await expect(window.getByRole('button', { name: '다시 발행', exact: true })).toHaveCount(0)
})

test('저장하지 못한 채 비공개로 바꿔도 다시 보내는 저장과 겹치지 않아 충돌로 보지 않고 고친 값을 잃지 않는다', async ({ page }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '겹칠 뻔한 글')
  await page.goto(`/admin/posts/${posts.public}`)
  const saves = await answerSaves(page, (turn, route) => (turn === 1 ? route.abort() : route.continue()))
  const answer = gate()
  await page.route(UNPUBLISH_URL, async (route) => {
    const response = await route.fetch()
    await answer.opened
    await route.fulfill({ response })
  })
  await titleBox(page).fill('내가 고친 제목')
  await statusSentence(page).click()
  await unpublishButton(page).click()
  await expect.poll(saves).toBe(1)
  await page.waitForTimeout(PAST_FIRST_RETRY)
  answer.open()
  await expect(statusWindow(page)).toContainText('비공개로 바꿨어요')
  await expect(page.locator('.sentence')).toHaveText(PRIVATE)
  await expect(conflictDialog(page)).toHaveCount(0)
  expect(await serverPost(page, posts.public)).toMatchObject({ state: 'private', title: '내가 고친 제목' })
})

test('발행하는 동안 바꾼 카테고리는 발행이 끝난 뒤에 저장해 충돌로 보지 않는다', async ({ page }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '발행과 겹칠 글')
  const away = `발행 중에 고른 자리 ${Date.now()}`
  const category_id = await createCategory(page, away)
  await page.goto(`/admin/posts/${posts.changed}`)
  const answer = gate()
  await page.route('**/api/posts/*/publish', async (route) => {
    await answer.opened
    await route.continue()
  })
  const window = await openPublishWindow(page, '다시 발행')
  await window.getByRole('button', { name: '다시 발행', exact: true }).click()
  await expect(window.getByRole('button', { name: ko.postEdit.publish.processing, exact: true })).toBeVisible()
  await pick(window.getByRole('combobox', { name: ko.postEdit.category.label }), away)
  await page.waitForTimeout(LONGER_THAN_AUTOSAVE_DELAY)
  answer.open()
  await readerPage(page)
  await backToWorkroom(page)
  await expect(statusSentence(page)).toHaveText(CHANGED)
  await expect(conflictDialog(page)).toHaveCount(0)
  expect(await serverPost(page, posts.changed)).toMatchObject({ state: 'public', category_id })
})

test('인터넷이 끊긴 채 비공개로 바꾸거나 다시 발행하면 창에 갇히지 않고 까닭을 보며, 고친 값은 이어지면 저장한다', async ({
  page,
  context,
}) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '끊긴 채 누를 글')
  await page.goto(`/admin/posts/${posts.changed}`)
  const window = await openPublishWindow(page, '다시 발행')
  const republish = window.getByRole('button', { name: '다시 발행', exact: true })
  await expect(republish).toBeEnabled()
  await context.setOffline(true)
  await republish.click()
  await expect(window.getByRole('alert')).toHaveText(ko.common.networkError)
  await page.keyboard.press('Escape')
  await expect(window).toHaveCount(0)

  await titleBox(page).fill('끊긴 채 고친 제목')
  await statusSentence(page).click()
  await unpublishButton(page).click()
  await expect(statusWindow(page).getByRole('alert')).toHaveText(ko.common.networkError)
  await page.keyboard.press('Escape')
  await expect(statusWindow(page)).toHaveCount(0)
  await expect(statusSentence(page)).toHaveText(`공개 · ${OFFLINE}`)

  await context.setOffline(false)
  await expect(statusSentence(page)).toHaveText(CHANGED)
  expect(await serverPost(page, posts.changed)).toMatchObject({ state: 'public', title: '끊긴 채 고친 제목' })
  await makePrivate(page)
  await expect(statusSentence(page)).toHaveText(PRIVATE)
})

test('버전 충돌이 나면 고르기 전에도 문장은 서버의 지금 공개 상태를 말한다', async ({ page }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '다른 기기가 바꿀 글')
  await page.goto(`/admin/posts/${posts.public}`)
  await expect(statusSentence(page)).toHaveText(PUBLIC)
  await unpublishOnAnotherDevice(page, posts.public)
  await editPost(page, posts.public, { title: '다른 기기에서 고친 제목' })
  await titleBox(page).fill('이 기기에서 고친 제목')
  await expect(conflictDialog(page)).toBeVisible()
  await expect(page.locator('.sentence')).toHaveText(`나만 보기 · ${CONFLICT}`)

  await page.goto(`/admin/posts/${posts.private}`)
  await expect(statusSentence(page)).toHaveText(PRIVATE)
  await editPost(page, posts.private, { title: '다른 기기에서 발행한 제목' })
  await publishAsSaved(page, posts.private)
  const window = await openPublishWindow(page, '발행')
  await window.getByRole('button', { name: '발행', exact: true }).click()
  await expect(conflictDialog(page)).toBeVisible()
  await expect(page.locator('.sentence')).toHaveText(`공개 · ${CONFLICT}`)
})

test('비공개로 바꾸는 동안 버전 충돌이 나도 창이 남아 까닭을 보이고, 창을 닫은 뒤에 충돌을 묻는다', async ({ page }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '숨기다 충돌할 글')
  await page.goto(`/admin/posts/${posts.public}`)
  await expect(statusSentence(page)).toHaveText(PUBLIC)
  await editPost(page, posts.public, { title: '다른 기기에서 고친 제목' })
  const answer = gate()
  await page.route(UNPUBLISH_URL, async (route) => {
    await answer.opened
    await route.abort()
  })
  await titleBox(page).fill('이 기기에서 고친 제목')
  const publishButton = await box(inBar(page, '다시 발행'))
  await statusSentence(page).click()
  await unpublishButton(page).click()
  await expect(page.locator('.sentence')).toHaveText(`공개 · ${CONFLICT}`)
  await expect(unpublishButton(page)).toBeDisabled()
  await expect(conflictDialog(page)).toHaveCount(0)
  await page.mouse.click(publishButton.x + publishButton.width / 2, publishButton.y + publishButton.height / 2)
  await expect(page.getByRole('dialog')).toHaveCount(1)
  answer.open()
  await expect(statusWindow(page).getByRole('alert')).toHaveText(ko.common.networkError)
  await expect(conflictDialog(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(statusWindow(page)).toHaveCount(0)
  await conflictDialog(page).getByRole('button', { name: ko.conflict.overwrite }).click()
  await expect(statusSentence(page)).toHaveText(CHANGED)
  expect(await serverPost(page, posts.public)).toMatchObject({ state: 'public', title: '이 기기에서 고친 제목' })
})

test('브라우저의 기본 글자를 키워도 좁은 화면의 문장은 막대 안에 있고 본문과 겹치지 않는다', async ({ page }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '글자를 키울 글')
  const browser = await page.context().newCDPSession(page)
  for (const standard of [16, 20, 24]) {
    await browser.send('Page.setFontSizes', { fontSizes: { standard } })
    for (const width of [320, 360, 390]) {
      const where = `${standard}px 글자, ${width}px 화면`
      await page.setViewportSize({ width, height: 800 })
      await page.goto(`/admin/posts/${posts.changed}`)
      await expect(statusSentence(page)).toHaveText(CHANGED)
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(`${standard}px`)
      const bar = await box(page.getByRole('banner'))
      const sentence = await box(statusSentence(page))
      const publishButton = await box(inBar(page, '다시 발행'))
      expect(sentence.y, where).toBeGreaterThanOrEqual(publishButton.y + publishButton.height)
      expect(sentence.y + sentence.height, where).toBeLessThanOrEqual(bar.y + bar.height)
      expect((await box(page.locator('.sheet-head'))).y, where).toBeGreaterThanOrEqual(bar.y + bar.height)
    }
  }
})

test('인터넷이 이어진 순간에는 저장하지 못했다고 읽지 않는다', async ({ page, context }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '이어질 글')
  await page.goto(`/admin/posts/${posts.private}`)
  await expect(statusSentence(page)).toHaveText(PRIVATE)
  const heard = await rememberWhatIsSpoken(page)
  await context.setOffline(true)
  const failed = page.waitForEvent('requestfailed')
  await titleBox(page).fill('끊긴 채 고침')
  await failed
  await expect(statusSentence(page)).toHaveText(`나만 보기 · ${OFFLINE}`)
  await context.setOffline(false)
  await expect(statusSentence(page)).toHaveText(PRIVATE)
  expect(await heard()).toEqual([OFFLINE])
})

test('쉬지 않고 쓰는 동안 저장됐다가 다시 실패하면 그 실패도 읽는다', async ({ page }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '쉬지 않고 쓸 글')
  await page.goto(`/admin/posts/${posts.private}`)
  await expect(statusSentence(page)).toHaveText(PRIVATE)
  const heard = await rememberWhatIsSpoken(page)
  const second = gate()
  const saves = await answerSaves(page, async (turn, route) => {
    if (turn !== 2) return route.abort()
    await second.opened
    await route.continue()
  })
  await titleBox(page).fill('하나')
  await expect.poll(heard).toEqual([FAILED])
  await titleBox(page).fill('하나 둘')
  await expect.poll(saves).toBe(2)
  await titleBox(page).fill('하나 둘 셋')
  second.open()
  await expect.poll(saves).toBeGreaterThanOrEqual(3)
  await expect.poll(heard).toEqual([FAILED, FAILED])
})

test('비공개로 바꾸기를 두 번 눌러도 한 번만 바꾸고 결과를 남긴다', async ({ page }) => {
  await logIn(page)
  const category = await createCategory(page, '두 번 누를 자리')
  for (const gap of [0, 60, 200]) {
    const id = await createPost(page, `두 번 누를 글 ${gap}`, [paragraph('본문')], category)
    await publishAsSaved(page, id)
    await page.goto(`/admin/posts/${id}`)
    let requests = 0
    page.on('request', (request) => {
      if (request.url().endsWith(`${id}/unpublish`)) requests += 1
    })
    await statusSentence(page).click()
    const button = await box(unpublishButton(page))
    await page.mouse.move(button.x + button.width / 2, button.y + button.height / 2)
    await page.mouse.down()
    await page.mouse.up()
    await page.waitForTimeout(gap)
    await page.mouse.down({ clickCount: 2 })
    await page.mouse.up({ clickCount: 2 })
    await expect(page.locator('.sentence'), `${gap}ms`).toHaveText(PRIVATE)
    await expect(statusWindow(page), `${gap}ms`).toContainText('비공개로 바꿨어요')
    expect(requests, `${gap}ms`).toBe(1)
    await page.waitForTimeout(PAST_DOUBLE_PRESS)
    await page.mouse.click(OUTSIDE_THE_WINDOW.x, OUTSIDE_THE_WINDOW.y)
    await expect(statusWindow(page), `${gap}ms`).toHaveCount(0)
  }
})

test('다른 기기가 이미 비공개로 바꾼 글이면 고칠 것을 찾으라고 하지 않고 나만 보기라고 말한다', async ({ page }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '이미 숨긴 글')
  await page.goto(`/admin/posts/${posts.public}`)
  await expect(statusSentence(page)).toHaveText(PUBLIC)
  await unpublishOnAnotherDevice(page, posts.public)
  await statusSentence(page).click()
  await unpublishButton(page).click()
  await expect(statusWindow(page)).toHaveText('나만 볼 수 있어요. 발행하면 독자도 볼 수 있어요.')
  await expect(statusWindow(page)).toBeFocused()
  await expect(page.locator('.sentence')).toHaveText(PRIVATE)
})

test('버전 충돌을 안고 다시 누른 글이 이미 비공개면 창과 문장과 불러온 글이 모두 나만 보기라고 말한다', async ({ page }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '답을 놓친 글')
  await page.goto(`/admin/posts/${posts.public}`)
  await expect(statusSentence(page)).toHaveText(PUBLIC)
  await editPost(page, posts.public, { title: '다른 기기에서 고친 제목' })
  await page.route(
    UNPUBLISH_URL,
    async (route) => {
      await route.fetch()
      await route.abort()
    },
    { times: 1 },
  )
  await titleBox(page).fill('이 기기에서 고친 제목')
  await statusSentence(page).click()
  await unpublishButton(page).click()
  await expect(statusWindow(page).getByRole('alert')).toHaveText(ko.common.networkError)
  await unpublishButton(page).click()
  await expect(statusWindow(page)).toHaveText('나만 볼 수 있어요. 발행하면 독자도 볼 수 있어요.')
  await expect(page.locator('.sentence')).toHaveText(`나만 보기 · ${CONFLICT}`)
  await page.keyboard.press('Escape')
  await conflictDialog(page).getByRole('button', { name: ko.conflict.load }).click()
  await expect(titleBox(page)).toHaveValue('다른 기기에서 고친 제목')
  await expect(statusSentence(page)).toHaveText(PRIVATE)
})

test('발행을 기다리는 동안 더 고친 것을 저장하지 못하면 발행하지 않는다', async ({ page }) => {
  await logIn(page)
  const posts = await postsInEveryState(page, '덜 저장된 글')
  const away = `저장하지 못할 자리 ${Date.now()}`
  await createCategory(page, away)
  await page.goto(`/admin/posts/${posts.changed}`)
  const first = gate()
  await answerSaves(page, async (turn, route) => {
    if (turn > 1) return route.abort()
    await first.opened
    await route.continue()
  })
  let published = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/publish')) published += 1
  })
  await titleBox(page).fill('먼저 저장할 제목')
  const window = await openPublishWindow(page, '다시 발행')
  await window.getByRole('button', { name: '다시 발행', exact: true }).click()
  await pick(window.getByRole('combobox', { name: ko.postEdit.category.label }), away)
  await page.waitForTimeout(LONGER_THAN_AUTOSAVE_DELAY)
  first.open()
  await expect(window.getByRole('alert')).toHaveText(ko.postEdit.publish.saveFailed)
  expect(published).toBe(0)
})
