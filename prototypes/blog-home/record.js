const TODAY = '2026-12-25'
const DAY = 86400000
const YEAR_DAYS = 365
const CHARACTERS_PER_MINUTE = 450
const LEVEL_STARTS = [0, 300, 1500, 5000]
const VIEWS = { day: '일별', week: '주간', sum: '누적' }
let recordView = 'day'

const at = (day) => Date.parse(day)
const dayOf = (time) => new Date(time).toISOString().slice(0, 10)
const weekdayOf = (time) => new Date(time).getUTCDay()
const mondayOf = (time) => time - ((weekdayOf(time) + 6) % 7) * DAY
const shortDay = (day) => {
  const [year, month, date] = day.split('-').map(Number)
  return `${year === Number(TODAY.slice(0, 4)) ? '' : `${year}년 `}${month}월 ${date}일`
}

function writingDays(posts) {
  const days = new Map()
  const add = (day, amount, published) => {
    const known = days.get(day) ?? { amount: 0, published: 0 }
    days.set(day, { amount: known.amount + amount, published: known.published + published })
  }
  for (const post of posts) {
    add(post.date, post.minutes * CHARACTERS_PER_MINUTE, 1)
    const later = at(post.date) + (1 + (post.minutes * 7) % 9) * DAY
    if (post.minutes % 2 && later <= at(TODAY)) add(dayOf(later), post.minutes * 60, 0)
  }
  return days
}

function lastYear() {
  const end = at(TODAY)
  const first = end - (YEAR_DAYS - 1) * DAY
  const sunday = first - weekdayOf(first) * DAY
  return { first, days: Array.from({ length: (end - sunday) / DAY + 1 }, (_, step) => sunday + step * DAY) }
}

function streaks(posts) {
  const weeks = [...new Set(posts.map((post) => mondayOf(at(post.date))))].sort((a, b) => a - b)
  const ends = weeks.map((week, index) => ({ week, run: 1, index }))
  for (const end of ends) if (end.index && end.week - ends[end.index - 1].week === 7 * DAY) end.run = ends[end.index - 1].run + 1
  const last = ends.at(-1)
  return { longest: Math.max(...ends.map((end) => end.run)), now: mondayOf(at(TODAY)) - last.week <= 7 * DAY ? last.run : 0 }
}

function facts(posts, days) {
  const { first } = lastYear()
  const written = [...days.keys()].filter((day) => at(day) >= first).length
  const { longest, now } = streaks(posts)
  const items = [
    ['발행한 글', `${posts.length}편`],
    ['글 쓴 날(1년)', `${written}일`],
    ['다 읽는 데', minutesOf({ minutes: posts.reduce((sum, post) => sum + post.minutes, 0) })],
    ['첫 글', posts.at(-1).date.split('-').map(Number).join('. ') + '.'],
    ['최장 연속 발행', `${longest}주`],
    ['지금 연속 발행', `${now}주`],
  ]
  return `<dl class="facts" aria-label="블로그 정보">${each(items, ([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`)}</dl>`
}

const levelOf = (day) => (day ? LEVEL_STARTS.filter((start) => day.amount >= start).length : 0)

function dayTip(day, wrote) {
  if (!wrote) return `${shortDay(day)} · 기록 없음`
  return `${shortDay(day)} · ${wrote.published ? `글을 쓰고 ${wrote.published}편 발행` : '글을 고침'}`
}

function weekly(posts) {
  const { first, days } = lastYear()
  const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, week) => days[week * 7])
  const before = posts.filter((post) => at(post.date) < first).length
  const counts = weeks.map((start) => posts.filter((post) => at(post.date) >= Math.max(start, first) && at(post.date) < start + 7 * DAY).length)
  let total = before
  return weeks.map((start, index) => ({ start, count: counts[index], sum: (total += counts[index]) }))
}

function monthNames(days) {
  const names = []
  for (let week = 0; week * 7 < days.length; week += 1) {
    const month = new Date(days[week * 7]).getUTCMonth() + 1
    if (names.at(-1)?.month !== month) names.push({ month, column: week + 1 })
  }
  const weeks = Math.ceil(days.length / 7)
  return names.filter(({ column }, index) => (names[index + 1]?.column ?? column + 3) - column >= 3 && weeks - column >= 2)
}

function record(posts, days) {
  const { first, days: cells } = lastYear()
  const written = [...days.keys()].filter((day) => at(day) >= first).length
  const published = posts.filter((post) => at(post.date) >= first).length
  const weeks = weekly(posts)
  const summary = `지난 1년 동안 ${written}일 글을 썼고, ${published}편을 발행했어요`
  const most = Math.max(1, ...weeks.map((week) => (recordView === 'sum' ? week.sum : week.count)))
  const bar = ({ start, count, sum }) => {
    const value = recordView === 'sum' ? sum : count
    const tip = recordView === 'sum' ? `${shortDay(dayOf(Math.min(start + 6 * DAY, at(TODAY))))}까지 · 모두 ${sum}편` : `${shortDay(dayOf(start))}부터 한 주 · ${count}편 발행`
    return `<i data-tip="${tip}"><u style="height:${(value / most) * 100}%"></u></i>`
  }
  const body = recordView === 'day'
    ? `<div class="cells">${each(cells, (time) => (time < first ? '<i></i>' : `<i class="level-${levelOf(days.get(dayOf(time)))}" data-tip="${dayTip(dayOf(time), days.get(dayOf(time)))}"></i>`))}</div>`
    : `<div class="bars">${each(weeks, bar)}</div>`
  const legend = recordView === 'day'
    ? `<p class="legend" aria-hidden="true">적음 ${each([0, 1, 2, 3, 4], (level) => `<i class="level-${level}"></i>`)} 많음</p>`
    : `<p class="legend" aria-hidden="true">${recordView === 'sum' ? `모두 ${posts.length}편` : `가장 많은 주 ${most}편`}</p>`
  return `<section class="block" aria-labelledby="record-title">
    <div class="block-head"><h2 id="record-title">글쓰기 기록</h2><div class="views">${each(Object.entries(VIEWS), ([view, name]) => `<button type="button" data-view="${view}" aria-pressed="${view === recordView}">${name}</button>`)}</div></div>
    <div class="record-scroll" tabindex="0" role="img" aria-label="${summary}"><div class="record" style="--weeks:${weeks.length}">
      ${body}
      <div class="months">${each(monthNames(cells), ({ month, column }) => `<span style="grid-column:${column}">${month}월</span>`)}</div>
    </div></div>
    <div class="record-foot"><p>${summary}</p>${legend}</div>
  </section>`
}

const tip = document.body.appendChild(document.createElement('div'))
tip.className = 'tip'
tip.hidden = true
function showTip(event) {
  const cell = event.target.closest?.('[data-tip]')
  tip.hidden = !cell
  if (!cell) return
  tip.textContent = cell.dataset.tip
  const { left, width, top } = cell.getBoundingClientRect()
  const half = tip.offsetWidth / 2
  tip.style.left = `${Math.min(Math.max(left + width / 2, half + 8), innerWidth - half - 8)}px`
  tip.style.top = `${top - tip.offsetHeight - 8}px`
}
addEventListener('pointerover', showTip)
addEventListener('scroll', () => (tip.hidden = true), { passive: true, capture: true })
